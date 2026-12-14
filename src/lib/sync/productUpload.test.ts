import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createMockFetch } from "@/lib/api/mock";
import { resetServerWake } from "@/lib/api/wake";
import { readSession, readSessionEnded, saveSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import {
    createProduct,
    deleteProduct,
    getProduct,
    listPendingUploads,
    markUploaded,
    type ProductInput,
} from "@/lib/db/products";

import { readConsent, saveConsent } from "./consent";
import { STATUS_CODES, planBatches, toProductDto, uploadPendingProducts, type PendingUpload } from "./productUpload";
import { readUploadState, startUpload } from "./uploadState";

// 서버 주소는 모듈을 읽을 때 정해진다 — import 보다 먼저 넣는다
vi.hoisted(() => (process.env.NEXT_PUBLIC_API_URL = "https://api.test"));
const mock = createMockFetch({ delayMs: 0 });

const input = (overrides: Partial<ProductInput> = {}): ProductInput => ({
    name: "아크릴 키링",
    price: 5000,
    count: 1,
    isGift: false,
    category: "기타",
    status: "NEW",
    place: "책장",
    modelName: "",
    brandName: "",
    barcode: "",
    purchaseDate: "2026-11-30",
    purchasePlace: "",
    memo: "첫 뽑기",
    ...overrides,
});

const photo = () => new Blob(["jpeg"], { type: "image/jpeg" });

/** 이름을 차례로 저장한다. 올리는 순서가 만든 순서라 시각을 1초씩 벌린다 */
async function seed(names: string[]) {
    const ids: string[] = [];
    for (const [i, name] of names.entries()) {
        vi.spyOn(Date, "now").mockReturnValue(1_000_000 + i * 1000);
        ids.push(await createProduct(input({ name }), [photo()]));
    }
    vi.mocked(Date.now).mockRestore();
    return ids;
}

const posts = () => vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method === "POST");
const names = (form: FormData) =>
    [...form.entries()]
        .filter(([key]) => key.endsWith(".dto"))
        .map(([, value]) => JSON.parse(value as string).productNm);
const sentNames = () => posts().map(([, init]) => names(init?.body as FormData));
const pendingNames = async () => (await listPendingUploads()).map((product) => product.name);

/** 이 토큰으로 오는 상품 등록은 401 — 서버가 로그인을 받아 주지 않는 상황. 나머지는 모의 서버가 답한다 */
const rejectTokens = (...rejected: string[]) =>
    vi.fn(async (url: string | URL, init: RequestInit = {}) => {
        const header = (init.headers as Record<string, string> | undefined)?.Authorization;
        if (
            init.method === "POST" &&
            String(url).endsWith("/api/product") &&
            rejected.some((t) => header === `Bearer ${t}`)
        ) {
            const body = { success: false, message: "로그인이 필요합니다.", code: 401 };
            return new Response(JSON.stringify(body), { status: 401, headers: { "Content-Type": "application/json" } });
        }
        return mock(url, init);
    });
const sentTokens = () => posts().map(([, init]) => (init?.headers as Record<string, string>).Authorization);

const upload = (overrides = {}) => uploadPendingProducts({ userIdx: 7, token: "token", ...overrides });

beforeEach(async () => {
    // 서버가 깨어 있다는 기억은 시험끼리 이어지지 않게 한다(#307)
    resetServerWake();
    await db.products.clear();
    await db.images.clear();
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
        removeItem: (key: string) => void store.delete(key),
    });
    vi.stubGlobal("fetch", vi.fn(mock));
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("올릴 기록 고르기와 표시", () => {
    it("올리지 않았고 지우지 않은 기록만, 오래된 것부터", async () => {
        const [first, second, third] = await seed(["하나", "둘", "셋"]);
        await deleteProduct(second);
        await markUploaded([first], 7);

        expect((await listPendingUploads()).map((product) => product.id)).toEqual([third]);
    });

    it("표시해도 updatedAt 은 그대로이고, 다른 계정이 덮어쓰지 않는다", async () => {
        const [id] = await seed(["하나"]);
        const before = (await getProduct(id))!.updatedAt;

        await markUploaded([id], 7);
        await markUploaded([id], 8);

        expect(await getProduct(id)).toMatchObject({ ownerId: 7, updatedAt: before });
    });
});

describe("서버로 보낼 값", () => {
    it("서버가 받는 칸에 맞춰 담는다", async () => {
        const [id] = await seed(["키링"]);

        expect(toProductDto((await getProduct(id))!, 7)).toEqual({
            userIdx: 7,
            productNm: "키링",
            content: "첫 뽑기",
            barcode: "",
            place: "책장",
            purchPrice: 5000,
            purchQty: 1,
            series: "",
            type: "",
            brand: "",
            statusCd: "0005",
            purchDate: "2026-11-30",
            purchPlace: "",
        });
    });

    it("시리즈·종류·브랜드·구매처·개수는 이름이 다른 서버 칸으로 간다", async () => {
        const id = await createProduct(
            input({
                name: "하치와레",
                count: 3,
                price: 4000,
                brandName: "반다이",
                purchasePlace: "가챠오션 홍대점",
                catalog: { seriesId: null, seriesName: "말랑 마스코트 3", variantId: null, variantName: "하치와레" },
            }),
        );

        expect(toProductDto((await getProduct(id))!, 7)).toMatchObject({
            purchQty: 3,
            purchPrice: 4000,
            series: "말랑 마스코트 3",
            type: "하치와레",
            brand: "반다이",
            purchPlace: "가챠오션 홍대점",
        });
    });

    it("선물은 가격 0으로 보낸다", async () => {
        const id = await createProduct(input({ isGift: true, price: 9000 }));

        expect(toProductDto((await getProduct(id))!, 7).purchPrice).toBe(0);
    });

    it("상태는 이름이 아니라 뜻이 같은 서버 코드로 바꾼다 — 나쁨 → 미개봉이 0001 → 0005", () => {
        expect(STATUS_CODES).toEqual({ BAD: "0001", POOR: "0002", GOOD: "0003", EXCELLENT: "0004", NEW: "0005" });
        // 코드는 모두 달라야 하고, 앱의 상태 다섯 가지를 빠짐없이 덮는다
        expect(new Set(Object.values(STATUS_CODES)).size).toBe(5);
    });

    it("서버가 받는 길이를 넘는 글자는 글자 수로 세어 잘라 보낸다", async () => {
        const long = `${"가".repeat(98)}😀😀😀`;
        const id = await createProduct(input({ name: long, brandName: "b".repeat(300), place: "p".repeat(300) }));

        const dto = toProductDto((await getProduct(id))!, 7);

        // 이모지는 한 글자로 센다 — 100 글자
        expect(Array.from(dto.productNm)).toHaveLength(100);
        expect(dto.productNm.endsWith("😀😀")).toBe(true);
        expect(dto.brand).toHaveLength(255);
        expect(dto.place).toHaveLength(255);
    });

    it("실제로 없는 날은 구매일을 비워 보낸다(서버가 날짜로 읽지 못하면 묶음 전체가 거절된다)", async () => {
        const send = async (purchaseDate: string) => {
            const id = await createProduct(input({ purchaseDate }));
            return toProductDto((await getProduct(id))!, 7).purchDate;
        };

        expect(await send("2026-02-28")).toBe("2026-02-28");
        expect(await send("2026-02-31")).toBe("");
        expect(await send("2026-2-3")).toBe("");
        expect(await send("")).toBe("");
    });

    it("상품 수·파트 수·크기 제한을 넘지 않게 나눈다", () => {
        const item = (images: Blob[] = []): PendingUpload => ({ id: "x", upload: { product: {}, images } });
        const sizes = (items: PendingUpload[]) => planBatches(items).map((batch) => batch.length);
        const megabytes = (n: number) => new Blob([new Uint8Array(n * 1024 * 1024)]);

        expect(sizes(Array.from({ length: 25 }, () => item()))).toEqual([10, 10, 5]);
        // 사진 6장이면 상품당 7파트 — 50파트에는 7개까지
        expect(sizes(Array.from({ length: 8 }, () => item(Array(6).fill(photo()))))).toEqual([7, 1]);
        const big = megabytes(9);
        expect(sizes(Array.from({ length: 4 }, () => item([big, big])))).toEqual([2, 2]);
        expect(sizes([])).toEqual([]);
    });
});

describe("올리기", () => {
    it("서버를 먼저 깨우고, 묶어 보낸 뒤 올린 계정을 적는다", async () => {
        const [first] = await seed(["하나", "둘"]);
        const progress = vi.fn();

        expect(await upload({ onProgress: progress })).toEqual({ total: 2, uploaded: 2 });

        expect(String(vi.mocked(fetch).mock.calls[0][0])).toBe("https://api.test/api/health");
        expect(sentNames()).toEqual([["하나", "둘"]]);
        expect(posts()[0][1]?.headers).toEqual({ Authorization: "Bearer token" });
        expect((posts()[0][1]?.body as FormData).getAll("products[0].files")).toHaveLength(1);
        expect(await getProduct(first)).toMatchObject({ ownerId: 7, name: "하나" });
        expect(progress.mock.calls).toEqual([
            [0, 2],
            [2, 2],
        ]);
    });

    it("한 번 올린 기록은 다시 보내지 않는다", async () => {
        await seed(["하나"]);
        await upload();
        vi.mocked(fetch).mockClear();

        expect(await upload()).toEqual({ total: 0, uploaded: 0 });
        expect(fetch).not.toHaveBeenCalled();
    });

    it("거절된 묶음은 하나씩 다시 보내고, 문제 있는 기록만 남긴다", async () => {
        await seed(["하나", "거절", "셋"]);

        expect(await upload()).toEqual({ total: 3, uploaded: 2 });

        expect(sentNames()).toEqual([["하나", "거절", "셋"], ["하나"], ["거절"], ["셋"]]);
        expect(await pendingNames()).toEqual(["거절"]);
    });

    it("하나씩 보내도 잇달아 실패하면 멈춘다", async () => {
        await seed(["장애", "장애", "장애", "장애", "장애"]);

        expect(await upload()).toEqual({ total: 5, uploaded: 0 });
        // 묶음 한 번 + 하나씩 세 번
        expect(posts()).toHaveLength(4);
    });

    it("응답을 못 받으면 등록됐는지 모르므로 다시 보내지 않고 표시도 하지 않는다", async () => {
        await seed(["하나", "끊김"]);

        expect(await upload()).toEqual({ total: 2, uploaded: 0 });

        expect(posts()).toHaveLength(1);
        expect(await pendingNames()).toEqual(["하나", "끊김"]);
    });

    it("서버가 깨어나지 않으면 아무것도 보내지 않는다", async () => {
        await seed(["하나"]);
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => {
                throw new TypeError("Failed to fetch");
            }),
        );

        expect(await upload()).toEqual({ total: 1, uploaded: 0 });
        expect(posts()).toHaveLength(0);
    });

    it("그 사이 계정이 바뀌면 보내지 않는다", async () => {
        await seed(["하나"]);

        expect(await upload({ isSameAccount: () => false })).toEqual({ total: 1, uploaded: 0 });
        expect(posts()).toHaveLength(0);
    });

    it("서버가 로그인을 받아 주지 않으면(401) 갱신한 토큰으로 같은 묶음을 다시 보낸다", async () => {
        await seed(["하나", "둘"]);
        vi.stubGlobal("fetch", rejectTokens("stale"));
        const renewToken = vi.fn(async () => "fresh");

        expect(await upload({ token: "stale", renewToken })).toEqual({ total: 2, uploaded: 2 });

        expect(renewToken).toHaveBeenCalledTimes(1);
        expect(sentTokens()).toEqual(["Bearer stale", "Bearer fresh"]);
        expect(sentNames()).toEqual([
            ["하나", "둘"],
            ["하나", "둘"],
        ]);
        expect(await pendingNames()).toEqual([]);
    });

    it("갱신한 토큰은 이어지는 묶음에도 쓰고, 갱신은 한 번만 한다", async () => {
        // 로그인하지 않으면 10개까지만 담을 수 있다(#311) — 12개를 담으려고 로그인한 상태로 만든다
        saveSession({
            token: "stale",
            user: { userIdx: 7, loginId: "nemo01", nickname: undefined, profileImageUrl: undefined },
        });
        await seed(Array.from({ length: 12 }, (_, i) => `기록${i + 1}`));
        vi.stubGlobal("fetch", rejectTokens("stale"));
        const renewToken = vi.fn(async () => "fresh");

        expect(await upload({ token: "stale", renewToken })).toEqual({ total: 12, uploaded: 12 });

        expect(renewToken).toHaveBeenCalledTimes(1);
        // 10개 묶음은 거절된 뒤 다시, 나머지 2개는 처음부터 새 토큰으로
        expect(sentTokens()).toEqual(["Bearer stale", "Bearer fresh", "Bearer fresh"]);
    });

    it("갱신하지 못하면 멈추고 기록은 올리지 않은 채 남긴다", async () => {
        await seed(["하나", "둘"]);
        vi.stubGlobal("fetch", rejectTokens("stale"));

        expect(await upload({ token: "stale", renewToken: async () => null })).toEqual({ total: 2, uploaded: 0 });

        expect(posts()).toHaveLength(1);
        expect(await pendingNames()).toEqual(["하나", "둘"]);
    });

    it("갱신하는 방법이 없어도 401 이면 하나씩 다시 보내지 않고 멈춘다", async () => {
        await seed(["하나", "둘"]);
        vi.stubGlobal("fetch", rejectTokens("stale"));

        expect(await upload({ token: "stale" })).toEqual({ total: 2, uploaded: 0 });

        expect(posts()).toHaveLength(1);
    });

    it("갱신한 토큰도 받아 주지 않으면 더 보내지 않는다", async () => {
        await seed(["하나", "둘"]);
        vi.stubGlobal("fetch", rejectTokens("stale", "fresh"));
        const renewToken = vi.fn(async () => "fresh");

        expect(await upload({ token: "stale", renewToken })).toEqual({ total: 2, uploaded: 0 });

        expect(renewToken).toHaveBeenCalledTimes(1);
        expect(sentTokens()).toEqual(["Bearer stale", "Bearer fresh"]);
    });

    it("갱신하는 사이에 계정이 바뀌면 새 토큰으로 보내지 않는다", async () => {
        await seed(["하나"]);
        vi.stubGlobal("fetch", rejectTokens("stale"));
        const isSameAccount = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);

        expect(await upload({ token: "stale", renewToken: async () => "fresh", isSameAccount })).toEqual({
            total: 1,
            uploaded: 0,
        });

        expect(posts()).toHaveLength(1);
    });

    it("10MB 를 넘는 사진이 있는 기록은 남겨 두고 나머지를 올린다", async () => {
        await createProduct(input({ name: "큰 사진" }), [new Blob([new Uint8Array(10 * 1024 * 1024 + 1)])]);
        await createProduct(input({ name: "보통" }), [photo()]);

        expect(await upload()).toEqual({ total: 2, uploaded: 1 });
        expect(await pendingNames()).toEqual(["큰 사진"]);
    });
});

describe("답과 상태", () => {
    it("답은 계정마다 따로 적는다", () => {
        expect(readConsent(7)).toBeNull();
        saveConsent(7, "yes");
        saveConsent(8, "no");

        expect([readConsent(7), readConsent(8), readConsent(9)]).toEqual(["yes", "no", null]);
    });

    it("로그인한 계정으로 올리고 결과를 상태에 남긴다", async () => {
        await seed(["하나"]);
        saveSession({
            token: "token",
            user: { userIdx: 7, loginId: "nemo01", nickname: undefined, profileImageUrl: undefined },
        });

        await startUpload(readSession()!);

        expect(readUploadState()).toEqual({ phase: "finished", userIdx: 7, total: 1, uploaded: 1 });
    });
});

describe("올리는 중에 새로 저장한 기록 (#491)", () => {
    const login = () =>
        saveSession({
            token: "token",
            user: { userIdx: 7, loginId: "nemo01", nickname: undefined, profileImageUrl: undefined },
        });

    it("올리는 도중에 저장한 기록은 이번 올리기에 빠져도 끝난 뒤 이어서 올라간다", async () => {
        await seed(["하나"]);
        login();

        // 첫 등록 요청을 붙잡아 두고, 그사이에 새 기록을 저장한다
        let release!: () => void;
        const gate = new Promise<void>((resolve) => (release = resolve));
        let held = false;
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string | URL, init: RequestInit = {}) => {
                if (init.method === "POST" && String(url).endsWith("/api/product") && !held) {
                    held = true;
                    await gate;
                }
                return mock(url, init);
            }),
        );

        const running = startUpload(readSession()!);
        await vi.waitFor(() => expect(posts()).toHaveLength(1));
        await createProduct(input({ name: "방금 저장" }), [photo()]);
        await startUpload(readSession()!); // 이미 올리는 중이라 바로 돌아온다
        release();
        await running;

        expect(sentNames()).toEqual([["하나"], ["방금 저장"]]);
        expect(await pendingNames()).toEqual([]);
    });

    it("올리는 사이에 로그아웃하면 이어서 올리지 않는다", async () => {
        await seed(["하나"]);
        login();

        let release!: () => void;
        const gate = new Promise<void>((resolve) => (release = resolve));
        vi.stubGlobal(
            "fetch",
            vi.fn(async (url: string | URL, init: RequestInit = {}) => {
                if (init.method === "POST" && String(url).endsWith("/api/product")) await gate;
                return mock(url, init);
            }),
        );

        const running = startUpload(readSession()!);
        await vi.waitFor(() => expect(posts()).toHaveLength(1));
        await createProduct(input({ name: "방금 저장" }), [photo()]);
        await startUpload(readSession()!);
        localStorage.removeItem("nemo:session");
        release();
        await running;

        expect(posts()).toHaveLength(1);
    });
});

describe("로그인이 만료됐을 때의 올리기 (#376)", () => {
    const login = (overrides: { token?: string; refreshToken?: string } = {}) =>
        saveSession({
            token: "stale",
            ...overrides,
            user: { userIdx: 7, loginId: "nemo01", nickname: undefined, profileImageUrl: undefined },
        });

    it("갱신 토큰으로 새 접근 토큰을 받아 이어서 올린다", async () => {
        await seed(["하나"]);
        vi.stubGlobal("fetch", rejectTokens("stale"));
        login({ refreshToken: "refresh-ok" });

        await startUpload(readSession()!);

        expect(readUploadState()).toEqual({ phase: "finished", userIdx: 7, total: 1, uploaded: 1 });
        expect(sentTokens()[0]).toBe("Bearer stale");
        expect(sentTokens()[1]).not.toBe("Bearer stale");
        // 로그인은 이어지고, 새 토큰이 저장돼 있다
        expect(readSession()?.token).not.toBe("stale");
        expect(readSession()?.refreshToken).toBe("refresh-ok");
        expect(readSessionEnded()).toBe(false);
        expect(await pendingNames()).toEqual([]);
    });

    it("갱신 토큰이 없는 예전 로그인이면 로그아웃시키고 이유를 남긴다. 기록은 그대로다", async () => {
        await seed(["하나"]);
        vi.stubGlobal("fetch", rejectTokens("stale"));
        login();

        await startUpload(readSession()!);

        expect(readSession()).toBeNull();
        expect(readSessionEnded()).toBe(true);
        expect(readUploadState()).toEqual({ phase: "finished", userIdx: 7, total: 1, uploaded: 0 });
        expect(await pendingNames()).toEqual(["하나"]);
    });

    it("갱신 토큰도 받아 주지 않으면(14일이 지남) 로그아웃시키고 이유를 남긴다", async () => {
        await seed(["하나"]);
        vi.stubGlobal("fetch", rejectTokens("stale"));
        login({ refreshToken: "expired" });

        await startUpload(readSession()!);

        expect(readSession()).toBeNull();
        expect(readSessionEnded()).toBe(true);
        expect(await pendingNames()).toEqual(["하나"]);
    });

    it("서버에 닿지 못해 갱신하지 못하면 로그인은 그대로 두고, 다음에 다시 올린다", async () => {
        await seed(["하나"]);
        vi.stubGlobal("fetch", rejectTokens("stale"));
        login({ refreshToken: "offline" });

        await startUpload(readSession()!);

        expect(readSession()).toMatchObject({ token: "stale", user: { userIdx: 7 } });
        expect(readSessionEnded()).toBe(false);
        expect(readUploadState()).toEqual({ phase: "finished", userIdx: 7, total: 1, uploaded: 0 });
        expect(await pendingNames()).toEqual(["하나"]);
    });
});
