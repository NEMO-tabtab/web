import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { createProduct, deleteProduct, listImages, saveCutout, type ProductInput } from "@/lib/db/products";

import { cutOutCovers, type CoverCutout } from "./covers";

const input = (name: string): ProductInput => ({
    name,
    price: 0,
    count: 1,
    isGift: false,
    category: "피규어",
    status: "NEW",
    place: "",
    modelName: "",
    brandName: "",
    barcode: "",
    purchaseDate: "",
    purchasePlace: "",
    memo: "",
});

const photo = (label: string) => new Blob([label], { type: "image/jpeg" });
const png = (label: string) => new Blob([label], { type: "image/png" });

/** 사진 내용에 "-mask" 를 붙인 마스크를 돌려주는 가짜 오리기. "fail" 이 든 사진은 못 오린다 */
const fakeCut = async (blob: Blob) => {
    const text = await blob.text();
    return text.includes("fail") ? null : { png: png(`${text}-mask`) };
};

beforeEach(async () => {
    await db.products.clear();
    await db.images.clear();
});

describe("cutOutCovers", () => {
    it("대표 사진을 하나씩 오려 저장하고, 오릴 때마다 알린다", async () => {
        const a = await createProduct(input("a"), [photo("a")]);
        const b = await createProduct(input("b"), [photo("b")]);
        const seen: CoverCutout[] = [];

        expect(await cutOutCovers([a, b], { cut: fakeCut, onEach: (each) => seen.push(each) })).toBe(2);
        expect(seen.map((each) => each.productId)).toEqual([a, b]);
        expect(seen[1].imageId).toBe((await listImages(b))[0].id);
        expect(seen.every((each) => each.fresh)).toBe(true);
        const [cover] = await listImages(b);
        expect(cover.cutout?.method).toBe("auto");
        expect(await cover.cutout!.mask.text()).toBe("b-mask");
    });

    it("이미 오려 둔 사진은 다시 오리지 않는다 — 손으로 고친 것을 덮지 않는다", async () => {
        const id = await createProduct(input("a"), [photo("a")]);
        await saveCutout((await listImages(id))[0].id, png("hand"), "hand");
        let calls = 0;

        const seen: CoverCutout[] = [];
        await cutOutCovers([id], {
            cut: async (blob) => {
                calls += 1;
                return fakeCut(blob);
            },
            onEach: (each) => seen.push(each),
        });
        expect(calls).toBe(0);
        expect(seen[0].fresh).toBe(false);
        expect(await seen[0].mask.text()).toBe("hand");
        expect((await listImages(id))[0].cutout?.method).toBe("hand");
    });

    it("못 오린 사진, 사진 없는 물건, 지운 물건은 건너뛴다. 못 오린 사진은 알린다", async () => {
        const failing = await createProduct(input("x"), [photo("fail")]);
        const noPhoto = await createProduct(input("y"));
        const gone = await createProduct(input("z"), [photo("z")]);
        await deleteProduct(gone);
        const failed: string[] = [];

        expect(await cutOutCovers([failing, noPhoto, gone], { cut: fakeCut, onFail: (id) => failed.push(id) })).toBe(0);
        const [cover] = await listImages(failing);
        expect(cover.cutout ?? null).toBeNull();
        expect(failed).toEqual([cover.id]);
    });

    it("멈추라고 하면 남은 것은 오리지 않는다", async () => {
        const a = await createProduct(input("a"), [photo("a")]);
        const b = await createProduct(input("b"), [photo("b")]);
        const controller = new AbortController();

        const count = await cutOutCovers([a, b], {
            cut: fakeCut,
            signal: controller.signal,
            onEach: () => controller.abort(),
        });
        expect(count).toBe(1);
        expect((await listImages(b))[0].cutout ?? null).toBeNull();
    });

    it("멈추라고 한 뒤에 끝난 오리기도 저장한다 — 이미 한 일을 헛수고로 만들지 않는다(#323)", async () => {
        const id = await createProduct(input("a"), [photo("a")]);
        const controller = new AbortController();

        const count = await cutOutCovers([id], {
            signal: controller.signal,
            cut: async (blob) => {
                controller.abort();
                return fakeCut(blob);
            },
        });
        expect(count).toBe(0);
        expect((await listImages(id))[0].cutout?.method).toBe("auto");
    });

    it("같은 물건을 동시에 부르면 한 번만 오리고, 부른 쪽 모두 결과를 받는다(#323)", async () => {
        const id = await createProduct(input("a"), [photo("a")]);
        let calls = 0;
        const slowCut = async (blob: Blob) => {
            calls += 1;
            await new Promise((resolve) => setTimeout(resolve, 20));
            return fakeCut(blob);
        };
        const first: CoverCutout[] = [];
        const second: CoverCutout[] = [];

        await Promise.all([
            cutOutCovers([id], { cut: slowCut, onEach: (each) => first.push(each) }),
            cutOutCovers([id], { cut: slowCut, onEach: (each) => second.push(each) }),
        ]);
        expect(calls).toBe(1);
        expect(first).toHaveLength(1);
        expect(second).toHaveLength(1);
    });

    it("모델을 준비하지 못하면 던진다 — 화면이 알리고 다시 해 볼 수 있게", async () => {
        const id = await createProduct(input("a"), [photo("a")]);
        await expect(
            cutOutCovers([id], {
                cut: () => Promise.reject(new Error("모델을 받지 못했어요")),
            }),
        ).rejects.toThrow("모델을 받지 못했어요");
    });
});
