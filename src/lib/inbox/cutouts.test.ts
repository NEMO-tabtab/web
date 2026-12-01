import { beforeEach, describe, expect, it } from "vitest";

import { cutOutCovers, saveCoverCutout } from "@/lib/cutout/covers";
import { db } from "@/lib/db";
import type { InboxItem } from "@/lib/db/inbox";
import { createProduct, getCoverImage, type ProductInput } from "@/lib/db/products";

import { cutInboxPhoto, needsCut } from "./cutouts";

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
