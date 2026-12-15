import { beforeEach, describe, expect, it } from "vitest";

import { cutOutCovers, saveCoverCutout } from "@/lib/cutout/covers";
import { db } from "@/lib/db";
import type { InboxItem } from "@/lib/db/inbox";
import { createProduct, getCoverImage, type ProductInput } from "@/lib/db/products";

import { cachedGoods } from "@/lib/cutout/goodsScan";
import { createMask } from "@/lib/cutout/mask";
import { findCandidates } from "@/lib/cutout/goods";

import { cutAndCountInboxPhoto, cutInboxPhoto, needsCut } from "./cutouts";

const photo = new Blob(["jpeg"], { type: "image/jpeg" });
const mask = new Blob(["mask"], { type: "image/png" });
const item = (overrides: Partial<InboxItem> = {}): InboxItem => ({
    id: "a",
    photo,
    name: "",
    addedDay: "2026-12-01",
    addedAt: 1,
    ...overrides,
});

describe("대기 중인 사진의 누끼", () => {
    it("아직 오려 보지 않았고 남기기로 한 사진만 오린다", () => {
        expect(needsCut(item())).toBe(true);
        expect(needsCut(item({ mask }))).toBe(false);
        expect(needsCut(item({ uncut: true }))).toBe(false);
        expect(needsCut(item({ keepPhoto: false }))).toBe(false);
    });

    it("오린 모양을 돌려주고, 못 오리면 다시 하지 않게 적는다", async () => {
        expect(await cutInboxPhoto(photo, async () => ({ png: mask }))).toEqual({ mask });
        expect(await cutInboxPhoto(photo, async () => null)).toEqual({ uncut: true });
    });
});

describe("오리면서 물건 수 알아보기(cutAndCountInboxPhoto)", () => {
    const blocks = (rects: [number, number, number, number][]) => {
        const mask = createMask(100, 60);
        for (const [x, y, w, h] of rects)
            for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) mask.data[j * 100 + i] = 1;
        return findCandidates(mask, { minShare: 0.001 });
    };

    it("물건이 둘 이상이면 수를 알리고, 나누기 창이 다시 찾지 않게 사진에 묶어 둔다", async () => {
        const found = blocks([
            [10, 10, 20, 20],
            [60, 30, 20, 20],
        ]);
        const sheet = new Blob(["sheet"], { type: "image/jpeg" });

        const result = await cutAndCountInboxPhoto(sheet, async () => ({ cutout: { png: mask }, found }));

        expect(result).toEqual({ change: { mask }, goods: 2 });
        expect(cachedGoods(sheet)).toBe(found);
    });

    it("하나뿐이면 알리지 않고 기억도 하지 않는다", async () => {
        const single = new Blob(["single"], { type: "image/jpeg" });

        const result = await cutAndCountInboxPhoto(single, async () => ({
            cutout: { png: mask },
            found: blocks([[10, 10, 20, 20]]),
        }));

        expect(result.goods).toBe(1);
        expect(cachedGoods(single)).toBeUndefined();
    });

    it("오리지 못해도 후보는 알린다 — 다시 오리지 않게 적는다", async () => {
        const result = await cutAndCountInboxPhoto(new Blob(["x"]), async () => ({ cutout: null, found: blocks([]) }));
        expect(result).toEqual({ change: { uncut: true }, goods: 0 });
    });
});

describe("기록할 때 오린 모양 붙이기", () => {
    const input = { name: "키링" } as ProductInput;

    beforeEach(() => Promise.all([db.products.clear(), db.images.clear()]));

    it("대표 사진에 붙이고, 그 뒤에는 다시 오리지 않는다", async () => {
        const id = await createProduct({ ...input, place: "", barcode: "", count: 1, price: 0 }, [photo], "a");

        await saveCoverCutout(id, mask);

        expect((await getCoverImage(id))?.cutout?.method).toBe("auto");
        let cuts = 0;
        await cutOutCovers([id], {
            cut: async () => {
                cuts += 1;
                return null;
            },
        });
        expect(cuts).toBe(0);
    });

    it("사진 없이 기록한 물건은 건너뛴다", async () => {
        const id = await createProduct({ ...input, place: "", barcode: "", count: 1, price: 0 }, [], "b");

        await expect(saveCoverCutout(id, mask)).resolves.toBeUndefined();
    });
});
