import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Session } from "@/lib/auth/session";
import { readSession } from "@/lib/auth/session";
import { ANONYMOUS_PRODUCT_LIMIT, isProductLimitError } from "@/lib/quota/productLimit";

import { applyImport, buildBackup, readBackup } from "./backup";
import { db } from "./index";
import {
    countProducts,
    createProduct,
    deleteProduct,
    listProducts,
    updateProduct,
    type ProductInput,
} from "./products";

// 로그인 상태를 바꿔 가며 본다 — 기본은 로그인하지 않은 기기
vi.mock("@/lib/auth/session", () => ({ readSession: vi.fn(() => null) }));

const session = { token: "t", user: { userIdx: 1, loginId: "tester" }, savedAt: 0 } satisfies Session;
const logIn = () => vi.mocked(readSession).mockReturnValue(session);
const logOut = () => vi.mocked(readSession).mockReturnValue(null);

const input = (name: string): ProductInput => ({
    name,
    price: 0,
    count: 1,
    isGift: false,
    category: "가챠",
    status: "GOOD",
    place: "",
    modelName: "",
    brandName: "",
    barcode: "",
    purchaseDate: "",
    purchasePlace: "",
    memo: "",
});

/** 물건을 n개 담는다(한도 안에서) */
const fill = async (n: number) => {
    for (let index = 0; index < n; index += 1) await createProduct(input(`물건 ${index + 1}`));
};

beforeEach(async () => {
    logOut();
    await db.products.clear();
    await db.images.clear();
});

describe("로그인하지 않았을 때 담는 수 제한 (#311)", () => {
    it("10개까지 담고, 열한 번째부터는 담지 않는다", async () => {
        await fill(ANONYMOUS_PRODUCT_LIMIT);
        expect(await countProducts()).toBe(10);

        const rejected = createProduct(input("열한 번째"));
        await expect(rejected).rejects.toSatisfy(isProductLimitError);
        await expect(rejected).rejects.toMatchObject({ limit: 10 });
        // 사진과 함께 담으려던 것도 남지 않는다
        await expect(createProduct(input("사진 있는 것"), [new Blob(["a"])])).rejects.toSatisfy(isProductLimitError);
        expect(await countProducts()).toBe(10);
        expect(await db.images.count()).toBe(0);
    });

    it("지운 물건은 세지 않는다 — 지우면 그만큼 다시 담을 수 있다", async () => {
        await fill(10);
        const [newest] = await listProducts();
        await deleteProduct(newest.id);

        expect(await countProducts()).toBe(9);
        await createProduct(input("다시 담음"));
        expect(await countProducts()).toBe(10);
        await expect(createProduct(input("또 하나"))).rejects.toSatisfy(isProductLimitError);
    });

    it("이미 담은 물건을 같은 id 로 다시 담으려 해도 오류가 아니다 — 대기함에서 다시 눌렀을 때", async () => {
        await fill(9);
        await createProduct(input("열 번째"), [], "draft-10");
        // 한도에 닿은 뒤에도 같은 id 는 이미 있으므로 그대로 끝난다
        await expect(createProduct(input("열 번째"), [], "draft-10")).resolves.toBe("draft-10");
        expect(await countProducts()).toBe(10);
    });

    it("이미 담은 물건은 한도에 닿아도 고칠 수 있다", async () => {
        await fill(10);
        const [first] = await listProducts();
        await updateProduct(first.id, { ...input("이름을 고침") });
        expect((await listProducts()).map((product) => product.name)).toContain("이름을 고침");
        expect(await countProducts()).toBe(10);
    });

    it("로그인하면 제한이 없다", async () => {
        logIn();
        await fill(13);
        expect(await countProducts()).toBe(13);
    });

    it("로그인해서 많이 담은 뒤 로그아웃해도 기록은 그대로 보이고, 새로 담는 것만 막힌다", async () => {
        logIn();
        await fill(12);
        logOut();

        expect(await listProducts()).toHaveLength(12);
        await expect(createProduct(input("새 물건"))).rejects.toSatisfy(isProductLimitError);
        expect(await countProducts()).toBe(12);
    });

    it("백업 가져오기는 제한하지 않는다 — 되살리는 길이 막히면 안 된다", async () => {
        logIn();
        await fill(12);
        const built = await buildBackup();
        await db.products.clear();
        await db.images.clear();
        logOut();

        const backup = await readBackup(built.blob);
        expect(await applyImport(backup)).toMatchObject({ added: 12 });
        expect(await countProducts()).toBe(12);
        // 10개를 넘긴 채로 가져와도 새로 담는 것만 막힌다
        await expect(createProduct(input("새 물건"))).rejects.toSatisfy(isProductLimitError);
    });
});
