import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "./index";
import {
    LISTING_NOTE_MAX,
    MAX_IMAGES,
    addMemoLine,
    createProduct,
    deleteProduct,
    fillProduct,
    findProductByBarcode,
    getCoverImage,
    getProduct,
    listImages,
    listProducts,
    normalizeListing,
    productValue,
    removeCutout,
    saveCutout,
    updateProduct,
    type ProductInput,
} from "./products";

// 이 시험은 저장 방식을 본다. 사진을 여러 장 담는 것은 로그인한 사람만 되므로(#388) 로그인한 기기로 둔다
vi.mock("@/lib/auth/session", () => ({
    readSession: vi.fn(() => ({ token: "t", user: { userIdx: 1, loginId: "tester" }, savedAt: 0 })),
}));

const input = (overrides: Partial<ProductInput> = {}): ProductInput => ({
    name: "맥북 프로",
    price: 2_000_000,
    count: 1,
    isGift: false,
    category: "전자기기",
    status: "GOOD",
    place: "",
    modelName: "",
    brandName: "",
    barcode: "",
    purchaseDate: "",
    purchasePlace: "",
    memo: "",
    ...overrides,
});

const blob = (label: string) => new Blob([label], { type: "image/jpeg" });

const origin = {
    shopId: "nemo-virtual",
    shopName: "네모 가상 굿즈샵 (예시)",
    layoutVersion: 1,
    floorId: "f1",
    floorLabel: "1층",
    slotId: "n3",
    machineNumber: 3,
    tier: 1,
    seriesId: "virtual-cats",
    seriesName: "(예시) 졸린 고양이 피규어",
};

beforeEach(async () => {
    await db.products.clear();
    await db.images.clear();
});

describe("createProduct", () => {
    it("기기에서 만든 id 로 저장하고 동기화 필드는 비워 둔다", async () => {
        const id = await createProduct(input());
        const product = await getProduct(id);

        expect(product).toMatchObject({ id, name: "맥북 프로", deletedAt: null, serverId: null, ownerId: null });
        expect(product!.createdAt).toBe(product!.updatedAt);
    });

    it("선물이면 가격을 0 으로, 수량은 1 이상 정수로 맞춘다", async () => {
        const id = await createProduct(input({ isGift: true, price: 5000, count: 0, name: "  선물  " }));
        expect(await getProduct(id)).toMatchObject({ name: "선물", price: 0, count: 1 });
    });

    it("이름이 비었거나 공백뿐이면 저장하지 않는다", async () => {
        await expect(createProduct(input({ name: "   " }))).rejects.toThrow();
        expect(await listProducts()).toEqual([]);
    });

    it(`사진은 ${MAX_IMAGES}장까지만 순서대로 저장한다`, async () => {
        const id = await createProduct(input(), ["a", "b", "c", "d"].map(blob));
        const images = await listImages(id);

        expect(images.map((image) => image.order)).toEqual([0, 1, 2]);
        expect(await (await getCoverImage(id))!.blob.text()).toBe("a");
    });
});

describe("listProducts", () => {
    it("최근 등록 순으로, 삭제한 물건은 빼고 돌려준다", async () => {
        const first = await createProduct(input({ name: "첫째" }));
        await new Promise((resolve) => setTimeout(resolve, 2));
        const second = await createProduct(input({ name: "둘째" }));
        await new Promise((resolve) => setTimeout(resolve, 2));
        const third = await createProduct(input({ name: "셋째" }));

        await deleteProduct(second);

        expect((await listProducts()).map((product) => product.id)).toEqual([third, first]);
    });
});

describe("updateProduct", () => {
    it("값을 고치고 updatedAt 을 올린다", async () => {
        const id = await createProduct(input());
        const before = (await getProduct(id))!;
        await new Promise((resolve) => setTimeout(resolve, 2));

        await updateProduct(id, input({ name: "맥북 에어", count: 2 }));
        const after = (await getProduct(id))!;

        expect(after).toMatchObject({ name: "맥북 에어", count: 2, createdAt: before.createdAt });
        expect(after.updatedAt).toBeGreaterThan(before.updatedAt);
    });

    it("사진을 지우고 덧붙이면 순서를 0부터 다시 매기고 최대 장수를 지킨다", async () => {
        const id = await createProduct(input(), ["a", "b", "c"].map(blob));
        const [a] = await listImages(id);

        await updateProduct(id, input(), { removeIds: [a.id], add: ["d", "e"].map(blob) });
        const images = await listImages(id);

        expect(images.map((image) => image.order)).toEqual([0, 1, 2]);
        expect(await Promise.all(images.map((image) => image.blob.text()))).toEqual(["b", "c", "d"]);
    });

    it("삭제한 물건은 고칠 수 없다", async () => {
        const id = await createProduct(input());
        await deleteProduct(id);
        await expect(updateProduct(id, input())).rejects.toThrow();
    });
});

describe("시리즈·종류 (catalog)", () => {
    const catalog = { seriesId: null, seriesName: "치이카와 마스코트", variantId: null, variantName: "하치와레" };

    it("등록할 때 넘긴 시리즈·종류가 그대로 저장된다", async () => {
        const id = await createProduct(input({ catalog }));
        expect((await getProduct(id))!.catalog).toEqual(catalog);
    });

    it("이름의 앞뒤 공백을 떼고, 종류 이름이 비면 종류를 모르는 것으로 저장한다", async () => {
        const id = await createProduct(
            input({ catalog: { seriesId: "s1", seriesName: " 산리오 ", variantId: "v1", variantName: "  " } }),
        );
        expect((await getProduct(id))!.catalog).toEqual({
            seriesId: "s1",
            seriesName: "산리오",
            variantId: null,
            variantName: null,
        });
    });

    it("시리즈 이름이 비면 고르지 않은 것(null)으로 저장한다", async () => {
        const id = await createProduct(input({ catalog: { ...catalog, seriesName: " " } }));
        expect((await getProduct(id))!.catalog).toBeNull();
    });

    it("시리즈·종류를 넘기지 않고 고치면 기존 값이 남고, null 을 넘기면 지워진다", async () => {
        const id = await createProduct(input({ catalog }));
        await updateProduct(id, input({ name: "이름만 바꿈" }));
        expect(await getProduct(id)).toMatchObject({ name: "이름만 바꿈", catalog });

        await updateProduct(id, input({ catalog: null }));
        expect((await getProduct(id))!.catalog).toBeNull();
    });

    it("시리즈·종류 없이 등록한 기록은 없는 것으로 읽힌다", async () => {
        const id = await createProduct(input());
        expect((await getProduct(id))!.catalog ?? null).toBeNull();
    });
});

describe("내놓기 (listing)", () => {
    const sell = { kind: "sell", askingPrice: 4500, note: "미개봉" } as const;
    const swap = { kind: "swap", askingPrice: null, note: "치이카와 구해요" } as const;

    it("등록할 때 넘긴 내놓기가 그대로 저장된다", async () => {
        const sellId = await createProduct(input({ listing: sell }));
        const swapId = await createProduct(input({ listing: swap }));
        expect((await getProduct(sellId))!.listing).toEqual(sell);
        expect((await getProduct(swapId))!.listing).toEqual(swap);
    });

    it("바꿔요에는 가격을 두지 않고, 팔아요의 가격은 0보다 큰 정수(원)만 남긴다", () => {
        expect(normalizeListing({ kind: "swap", askingPrice: 3000, note: "" })).toEqual({
            kind: "swap",
            askingPrice: null,
            note: "",
        });
        expect(normalizeListing({ kind: "sell", askingPrice: 0, note: "" })!.askingPrice).toBeNull();
        expect(normalizeListing({ kind: "sell", askingPrice: -5, note: "" })!.askingPrice).toBeNull();
        expect(normalizeListing({ kind: "sell", askingPrice: Number.NaN, note: "" })!.askingPrice).toBeNull();
        expect(normalizeListing({ kind: "sell", askingPrice: 1234.6, note: "" })!.askingPrice).toBe(1235);
    });

    it("메모는 앞뒤 공백을 떼고 길이를 자른다", () => {
        expect(normalizeListing({ kind: "sell", askingPrice: null, note: "  미개봉  " })!.note).toBe("미개봉");
        const long = "가".repeat(LISTING_NOTE_MAX + 20);
        expect(normalizeListing({ kind: "sell", askingPrice: null, note: long })!.note).toHaveLength(LISTING_NOTE_MAX);
    });

    it("모르는 종류거나 비어 있으면 내놓지 않은 것(null)으로 본다", () => {
        expect(normalizeListing(null)).toBeNull();
        expect(normalizeListing({ kind: "auction", askingPrice: 1, note: "" } as never)).toBeNull();
    });

    it("내놓기를 넘기지 않고 고치면 기존 값이 남고, null 을 넘기면 내놓지 않은 것이 된다", async () => {
        const id = await createProduct(input({ listing: sell }));
        await updateProduct(id, input({ name: "이름만 바꿈" }));
        expect(await getProduct(id)).toMatchObject({ name: "이름만 바꿈", listing: sell });

        await updateProduct(id, input({ listing: swap }));
        expect((await getProduct(id))!.listing).toEqual(swap);

        await updateProduct(id, input({ listing: null }));
        expect((await getProduct(id))!.listing).toBeNull();
    });

    it("내놓기 없이 등록한 기록은 없는 것으로 읽힌다", async () => {
        const id = await createProduct(input());
        expect((await getProduct(id))!.listing ?? null).toBeNull();
    });
});

describe("뽑은 곳 (origin)", () => {
    it("등록할 때 고른 뽑은 곳을 그대로 저장한다", async () => {
        const id = await createProduct(input({ origin }));
        expect((await getProduct(id))!.origin).toEqual(origin);
    });

    it("수정할 때 뽑은 곳을 넘기지 않으면 기존 값을 그대로 둔다", async () => {
        const id = await createProduct(input({ origin }));
        await updateProduct(id, input({ name: "이름만 바꿈" }));
        expect(await getProduct(id)).toMatchObject({ name: "이름만 바꿈", origin });
    });

    it("null 을 넘기면 지우고, 다른 곳을 넘기면 바꾼다", async () => {
        const id = await createProduct(input({ origin }));
        await updateProduct(id, input({ origin: { ...origin, tier: 0, seriesName: null, seriesId: null } }));
        expect((await getProduct(id))!.origin).toMatchObject({ tier: 0, seriesName: null });

        await updateProduct(id, input({ origin: null }));
        expect((await getProduct(id))!.origin).toBeNull();
    });

    it("뽑은 곳 없이 등록하면 필드가 없다 — 예전 기록과 같은 모양이다", async () => {
        const id = await createProduct(input());
        expect((await getProduct(id))!.origin ?? null).toBeNull();
    });
});

describe("deleteProduct", () => {
    it("기록은 남기고 deletedAt 만 찍으며 사진은 지운다", async () => {
        const id = await createProduct(input(), [blob("a")]);
        await deleteProduct(id);

        expect(await getProduct(id)).toBeUndefined();
        expect((await db.products.get(id))!.deletedAt).not.toBeNull();
        expect(await listImages(id)).toEqual([]);
    });
});

describe("오린 모양 (cutout)", () => {
    const mask = (label: string) => new Blob([label], { type: "image/png" });

    it("사진에 오린 모양을 붙이고 물건의 updatedAt 을 올린다", async () => {
        const id = await createProduct(input(), [blob("a")]);
        const before = (await getProduct(id))!.updatedAt;
        const [image] = await listImages(id);

        expect(await saveCutout(image.id, mask("m"), "auto")).toBe(true);
        const saved = (await listImages(id))[0].cutout!;
        expect(saved.method).toBe("auto");
        expect(await saved.mask.text()).toBe("m");
        expect((await getProduct(id))!.updatedAt).toBeGreaterThanOrEqual(before);
    });

    it("다시 오리면 바꾸고, 손으로 고친 것은 hand 로 남는다", async () => {
        const id = await createProduct(input(), [blob("a")]);
        const [image] = await listImages(id);
        await saveCutout(image.id, mask("auto"), "auto");
        await saveCutout(image.id, mask("hand"), "hand");
        const saved = (await listImages(id))[0].cutout!;
        expect(saved.method).toBe("hand");
        expect(await saved.mask.text()).toBe("hand");
    });

    it("다른 사진을 지워 순서가 바뀌어도 오린 모양은 그 사진에 남는다", async () => {
        const id = await createProduct(input(), [blob("a"), blob("b")]);
        const [first, second] = await listImages(id);
        await saveCutout(second.id, mask("m"), "auto");

        await updateProduct(id, input(), { removeIds: [first.id] });
        const [cover] = await listImages(id);
        expect(cover.id).toBe(second.id);
        expect(cover.order).toBe(0);
        expect(cover.cutout?.method).toBe("auto");
    });

    it("사진을 지우면 오린 모양도 함께 없어진다", async () => {
        const id = await createProduct(input(), [blob("a")]);
        const [image] = await listImages(id);
        await saveCutout(image.id, mask("m"), "auto");

        await updateProduct(id, input(), { removeIds: [image.id] });
        expect(await db.images.get(image.id)).toBeUndefined();
    });

    it("없는 사진이나 지운 물건의 사진에는 붙이지 않는다", async () => {
        const id = await createProduct(input(), [blob("a")]);
        const [image] = await listImages(id);
        await deleteProduct(id);

        expect(await saveCutout(image.id, mask("m"), "auto")).toBe(false);
        expect(await saveCutout("nothing", mask("m"), "auto")).toBe(false);
    });

    it("removeCutout 은 원래 사진으로 돌린다. 오리지 않은 사진이면 false", async () => {
        const id = await createProduct(input(), [blob("a")]);
        const [image] = await listImages(id);
        expect(await removeCutout(image.id)).toBe(false);

        await saveCutout(image.id, mask("m"), "auto");
        expect(await removeCutout(image.id)).toBe(true);
        expect((await listImages(id))[0].cutout ?? null).toBeNull();
    });
});

describe("fillProduct", () => {
    it("이름·카테고리·브랜드를 바꾸고 메모에 한 줄을 더한다. 다른 칸은 그대로 둔다", async () => {
        const id = await createProduct(
            input({ name: "이름 없는 물건", price: 3000, category: "기타", memo: "언니가 줌" }),
        );
        const before = await getProduct(id);

        const done = await fillProduct(id, {
            name: "  치이카와 하치와레 인형 ",
            category: "인형",
            brandName: "반다이",
            memoLine: "작품: 치이카와 / 캐릭터: 하치와레",
        });

        const after = await getProduct(id);
        expect(done).toBe(true);
        expect(after).toMatchObject({
            name: "치이카와 하치와레 인형",
            category: "인형",
            brandName: "반다이",
            memo: "언니가 줌\n작품: 치이카와 / 캐릭터: 하치와레",
            price: 3000,
        });
        expect(after!.updatedAt).toBeGreaterThanOrEqual(before!.updatedAt);
        expect(after!.createdAt).toBe(before!.createdAt);
    });

    it("넘기지 않은 칸은 건드리지 않는다", async () => {
        const id = await createProduct(input({ name: "이름 없는 물건", category: "기타", memo: "언니가 줌" }));

        await fillProduct(id, { name: "하치와레" });

        expect(await getProduct(id)).toMatchObject({ name: "하치와레", category: "기타", memo: "언니가 줌" });
    });

    it("같은 것을 두 번 채워도 메모가 늘지 않는다", async () => {
        const id = await createProduct(input({ name: "이름 없는 물건", memo: "" }));
        const fill = { name: "하치와레 인형", memoLine: "캐릭터: 하치와레" };

        await fillProduct(id, fill);
        await fillProduct(id, fill);

        expect((await getProduct(id))?.memo).toBe("캐릭터: 하치와레");
    });

    it("빈 이름이나 없는·지운 물건이면 바꾸지 않는다", async () => {
        const id = await createProduct(input({ name: "원래 이름" }));

        expect(await fillProduct(id, { name: "   ", category: "인형" })).toBe(false);
        expect(await fillProduct("없는-id", { name: "새 이름" })).toBe(false);
        await deleteProduct(id);
        expect(await fillProduct(id, { name: "새 이름" })).toBe(false);
        expect(await db.products.get(id)).toMatchObject({ name: "원래 이름", category: "전자기기" });
    });
});

describe("addMemoLine", () => {
    it("빈 메모에는 그 줄만, 있던 메모에는 줄을 바꿔 더한다", () => {
        expect(addMemoLine("", "작품: 치이카와")).toBe("작품: 치이카와");
        expect(addMemoLine("언니가 줌\n", "작품: 치이카와")).toBe("언니가 줌\n작품: 치이카와");
        expect(addMemoLine("작품: 치이카와", "작품: 치이카와")).toBe("작품: 치이카와");
        expect(addMemoLine("언니가 줌", "  ")).toBe("언니가 줌");
    });
});

describe("findProductByBarcode", () => {
    it("살아 있는 물건만 찾는다", async () => {
        const id = await createProduct(input({ barcode: " 8801234567890 " }));
        expect((await findProductByBarcode("8801234567890"))?.id).toBe(id);

        await deleteProduct(id);
        expect(await findProductByBarcode("8801234567890")).toBeUndefined();
        expect(await findProductByBarcode("")).toBeUndefined();
    });
});

describe("productValue", () => {
    it("1개당 가격 × 수량", () => {
        expect(productValue({ price: 1500, count: 3 })).toBe(4500);
    });
});

describe("id 를 정해 등록하기", () => {
    it("같은 id 로 다시 등록해도 기록과 사진이 하나만 남는다", async () => {
        const first = await createProduct(input({ name: "키링" }), [blob("a")], "draft-1");
        const second = await createProduct(input({ name: "다른 이름" }), [blob("b")], "draft-1");

        expect([first, second]).toEqual(["draft-1", "draft-1"]);
        expect((await getProduct("draft-1"))?.name).toBe("키링");
        expect(await listImages("draft-1")).toHaveLength(1);
    });

    it("지운 기록은 같은 id 로 되살리지 않는다", async () => {
        await createProduct(input(), [], "draft-2");
        await deleteProduct("draft-2");

        await createProduct(input(), [], "draft-2");

        expect(await getProduct("draft-2")).toBeUndefined();
    });
});
