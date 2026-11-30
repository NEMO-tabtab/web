import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createMockFetch } from "@/lib/api/mock";
import { readSession, saveSession } from "@/lib/auth/session";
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
import { planBatches, toProductDto, uploadPendingProducts, type PendingUpload } from "./productUpload";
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

const upload = (overrides = {}) => uploadPendingProducts({ userIdx: 7, token: "token", ...overrides });

beforeEach(async () => {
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
    it("서버가 쓰는 칸만 담는다", async () => {
        const [id] = await seed(["키링"]);

        expect(toProductDto((await getProduct(id))!, 7)).toEqual({
            userIdx: 7,
            productNm: "키링",
            content: "첫 뽑기",
            barcode: "",
            place: "책장",
        });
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
