import { beforeEach, describe, expect, it } from "vitest";

import { db } from "./index";
import { createProduct, listProducts } from "./products";
import {
    EMPTY_WISH,
    createWish,
    deleteWish,
    getWish,
    listWishes,
    markWishGot,
    unmarkWishGot,
    updateWish,
} from "./wishes";

const picture = () => new Blob(["그림"], { type: "image/jpeg" });

beforeEach(async () => {
    await Promise.all([db.products.clear(), db.images.clear(), db.wishes.clear()]);
});

describe("찜 저장 (#217)", () => {
    it("이름만 적어도 담기고, 나머지는 비어 있다", async () => {
        const id = await createWish({ ...EMPTY_WISH, name: "  하치와레 마스코트  " });

        expect(await getWish(id)).toMatchObject({
            name: "하치와레 마스코트",
            work: "",
            catalog: null,
            expectedPrice: null,
            link: "",
            place: "",
            image: null,
            gotProductId: null,
            deletedAt: null,
        });
    });

    it("이름이 비면 담지 않는다", async () => {
        await expect(createWish({ ...EMPTY_WISH, name: "   " })).rejects.toThrow("이름");
        expect(await listWishes()).toEqual([]);
    });

    it("적은 값을 정리해 담는다", async () => {
        const id = await createWish({
            name: "하치와레",
            work: " 치이카와 ",
            catalog: { seriesId: null, seriesName: " 말랑 마스코트 3 ", variantId: null, variantName: " " },
            expectedPrice: 0,
            link: "www.example.com/item",
            place: " 가챠오션 홍대점 ",
            memo: " 12월 발매 ",
        });

        expect(await getWish(id)).toMatchObject({
            work: "치이카와",
            catalog: { seriesName: "말랑 마스코트 3", variantName: null },
            expectedPrice: null,
            link: "https://www.example.com/item",
            place: "가챠오션 홍대점",
            memo: "12월 발매",
        });
    });

    it("최근에 담은 것부터 보여 준다", async () => {
        await createWish({ ...EMPTY_WISH, name: "먼저" });
        await new Promise((resolve) => setTimeout(resolve, 5));
        await createWish({ ...EMPTY_WISH, name: "나중" });

        expect((await listWishes()).map((wish) => wish.name)).toEqual(["나중", "먼저"]);
    });

    it("그림은 넘기지 않으면 그대로, null 을 넘기면 빠진다", async () => {
        const id = await createWish({ ...EMPTY_WISH, name: "그림 있는 것" }, picture());

        await updateWish(id, { ...EMPTY_WISH, name: "이름만 바꿈" });
        expect((await getWish(id))?.image).not.toBeNull();

        await updateWish(id, { ...EMPTY_WISH, name: "이름만 바꿈" }, null);
        expect((await getWish(id))?.image).toBeNull();
    });

    it("지우면 목록에서 빠지고, 표시만 남기며 그림은 바로 지운다", async () => {
        const id = await createWish({ ...EMPTY_WISH, name: "지울 것" }, picture());

        await deleteWish(id);

        expect(await listWishes()).toEqual([]);
        expect(await getWish(id)).toBeUndefined();
        const stored = await db.wishes.get(id);
        expect(stored?.deletedAt).not.toBeNull();
        expect(stored?.image).toBeNull();
        await expect(updateWish(id, { ...EMPTY_WISH, name: "되살리기" })).rejects.toThrow();
    });

    it("손에 넣으면 물건 기록과 잇고, 되돌릴 수 있다", async () => {
        const id = await createWish({ ...EMPTY_WISH, name: "갖고 싶던 것" });

        await markWishGot(id, "product-1");
        expect(await getWish(id)).toMatchObject({ gotProductId: "product-1" });
        expect((await getWish(id))?.gotAt).toEqual(expect.any(Number));

        await unmarkWishGot(id);
        expect(await getWish(id)).toMatchObject({ gotProductId: null, gotAt: null });
    });

    it("찜은 물건 목록과 합계에 섞이지 않는다", async () => {
        await createWish({ ...EMPTY_WISH, name: "아직 없는 것", expectedPrice: 50_000 });

        expect(await listProducts()).toEqual([]);

        await createProduct({
            name: "가진 것",
            price: 4_000,
            count: 1,
            isGift: false,
            category: "피규어",
            status: "GOOD",
            place: "",
            modelName: "",
            brandName: "",
            barcode: "",
            purchaseDate: "",
            purchasePlace: "",
            memo: "",
        });
        expect((await listProducts()).map((product) => product.price)).toEqual([4_000]);
    });
});
