import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Session } from "@/lib/auth/session";
import { readSession } from "@/lib/auth/session";
import { isPhotoLimitError } from "@/lib/quota/photoLimit";

import { applyImport, buildBackup, readBackup } from "./backup";
import { db } from "./index";
import { createProduct, getProduct, listImages, updateProduct, type ProductInput } from "./products";

// 로그인 상태를 바꿔 가며 본다 — 기본은 로그인하지 않은 기기
vi.mock("@/lib/auth/session", () => ({ readSession: vi.fn(() => null) }));

const session = { token: "t", user: { userIdx: 1, loginId: "tester" }, savedAt: 0 } satisfies Session;
const logIn = () => vi.mocked(readSession).mockReturnValue(session);
const logOut = () => vi.mocked(readSession).mockReturnValue(null);

const input = (name = "물건"): ProductInput => ({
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

const photo = (label: string) => new Blob([label], { type: "image/jpeg" });
const labels = async (id: string) => Promise.all((await listImages(id)).map((image) => image.blob.text()));

beforeEach(async () => {
    logOut();
    await db.products.clear();
    await db.images.clear();
});

describe("로그인하지 않았을 때 물건 하나에 담는 사진 (#388)", () => {
    it("사진 1장까지 담고, 2장부터는 아무것도 담지 않는다", async () => {
        const id = await createProduct(input("한 장"), [photo("a")]);
        expect(await labels(id)).toEqual(["a"]);
        await expect(createProduct(input("사진 없음"))).resolves.toBeTypeOf("string");

        const rejected = createProduct(input("두 장"), [photo("a"), photo("b")]);
        await expect(rejected).rejects.toSatisfy(isPhotoLimitError);
        await expect(rejected).rejects.toMatchObject({ limit: 1 });
        // 물건도 사진도 남지 않는다 — 사진만 말없이 버리지 않는다
        expect(await db.products.count()).toBe(2);
        expect(await db.images.count()).toBe(1);
    });

    it("로그인하면 3장까지 담는다. 3장을 넘으면 앞의 3장만 담는 것은 그대로다", async () => {
        logIn();
        const id = await createProduct(input(), [photo("a"), photo("b"), photo("c"), photo("d")]);
        expect(await labels(id)).toEqual(["a", "b", "c"]);
    });

    it("이미 사진이 있는 물건에는 더 붙이지 못하고, 그때 고친 다른 칸도 남지 않는다", async () => {
        const id = await createProduct(input("원래 이름"), [photo("a")]);

        const rejected = updateProduct(id, input("바꾼 이름"), { add: [photo("b")] });
        await expect(rejected).rejects.toSatisfy(isPhotoLimitError);

        expect((await getProduct(id))?.name).toBe("원래 이름");
        expect(await labels(id)).toEqual(["a"]);
    });

    it("사진을 지우면서 새 사진 1장을 붙이는 것은 된다", async () => {
        const id = await createProduct(input(), [photo("a")]);
        const [first] = await listImages(id);

        await updateProduct(id, input(), { removeIds: [first.id], add: [photo("b")] });
        expect(await labels(id)).toEqual(["b"]);
    });

    it("사진이 없던 물건에는 1장은 붙이지만 2장은 붙이지 못한다", async () => {
        const id = await createProduct(input());

        await expect(updateProduct(id, input(), { add: [photo("a"), photo("b")] })).rejects.toSatisfy(
            isPhotoLimitError,
        );
        expect(await labels(id)).toEqual([]);

        await updateProduct(id, input(), { add: [photo("a")] });
        expect(await labels(id)).toEqual(["a"]);
    });

    it("로그인해서 2~3장을 담아 둔 뒤 로그아웃해도 사진은 그대로이고 다른 칸은 고칠 수 있다. 새로 더하는 것만 막힌다", async () => {
        logIn();
        const id = await createProduct(input("예전 이름"), [photo("a"), photo("b"), photo("c")]);
        logOut();

        await updateProduct(id, input("새 이름"));
        expect((await getProduct(id))?.name).toBe("새 이름");
        expect(await labels(id)).toEqual(["a", "b", "c"]);

        await expect(updateProduct(id, input(), { add: [photo("d")] })).rejects.toSatisfy(isPhotoLimitError);
        // 하나만 지워서는 자리가 나지 않는다 — 1장 넘게 남아 있다
        const [first] = await listImages(id);
        await expect(updateProduct(id, input(), { removeIds: [first.id], add: [photo("d")] })).rejects.toSatisfy(
            isPhotoLimitError,
        );
        expect(await labels(id)).toEqual(["a", "b", "c"]);
    });

    it("사진을 지우기만 하는 것은 로그인하지 않아도 된다", async () => {
        logIn();
        const id = await createProduct(input(), [photo("a"), photo("b")]);
        logOut();

        const [first] = await listImages(id);
        await updateProduct(id, input(), { removeIds: [first.id] });
        expect(await labels(id)).toEqual(["b"]);
    });

    it("백업 가져오기는 제한하지 않는다 — 되살리는 길이 막히면 안 된다", async () => {
        logIn();
        const id = await createProduct(input("사진 셋"), [photo("a"), photo("b"), photo("c")]);
        const built = await buildBackup();
        await db.products.clear();
        await db.images.clear();
        logOut();

        const backup = await readBackup(built.blob);
        expect(await applyImport(backup)).toMatchObject({ added: 1 });
        expect(await labels(id)).toEqual(["a", "b", "c"]);
    });
});
