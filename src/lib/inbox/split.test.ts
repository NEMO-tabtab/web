import { beforeEach, describe, expect, it } from "vitest";

import { inbox, type InboxItem } from "@/lib/db/inbox";

import { replaceInboxItem, splitItem } from "./split";

const photo = (text: string) => new Blob([text], { type: "image/jpeg" });
const mask = new Blob(["mask"], { type: "image/png" });

const source: InboxItem = {
    id: "whole",
    photo: photo("whole"),
    name: "시리즈 사진",
    addedAt: 1000,
    addedDay: "2026-12-14",
    hash: "abc",
    barcode: "4901234567894",
    brandName: "브랜드",
    autoName: "자동 이름",
    aiNote: "AI가 이름을 채웠어요",
    price: "500",
    purchaseDate: "2026-12-10",
    keepPhoto: true,
};

describe("나눈 물건의 대기 항목(splitItem)", () => {
    it("이름은 비우고, 값·구매일은 이어받는다", () => {
        const item = splitItem(source, { id: "a", photo: photo("a"), mask }, 0);
        expect(item).toMatchObject({
            id: "a",
            name: "",
            price: "500",
            purchaseDate: "2026-12-10",
            addedDay: "2026-12-14",
            mask,
        });
        expect(item.uncut).toBeUndefined();
    });

    it("사진 전체에서 읽은 바코드·AI 답은 넘기지 않는다", () => {
        const item = splitItem(source, { id: "a", photo: photo("a"), mask }, 0);
        for (const key of ["barcode", "brandName", "autoName", "aiNote", "fill"] as const)
            expect(item[key]).toBeUndefined();
    });

    it("중복 확인용 해시는 첫째에만 둔다", () => {
        expect(splitItem(source, { id: "a", photo: photo("a"), mask }, 0).hash).toBe("abc");
        expect(splitItem(source, { id: "b", photo: photo("b"), mask }, 1).hash).toBeUndefined();
    });

    it("원래 자리 바로 뒤에 순서대로 놓이도록 넣은 시각을 조금씩 늦춘다", () => {
        const times = [0, 1, 2].map(
            (index) => splitItem(source, { id: String(index), photo: photo("x"), mask }, index).addedAt,
        );
        expect(times[0]).toBeGreaterThanOrEqual(source.addedAt);
        expect(times[1]).toBeGreaterThan(times[0]);
        expect(times[2]).toBeGreaterThan(times[1]);
        // 다음 사진(보통 1ms 뒤)보다는 앞에 있다
        expect(times[2]).toBeLessThan(source.addedAt + 1);
    });

    it("값이 없으면 칸을 만들지 않고, 오린 모양이 없으면 다시 오리지 않게 적는다", () => {
        const bare: InboxItem = { id: "x", photo: photo("x"), name: "", addedAt: 5, addedDay: "2026-12-14" };
        const item = splitItem(bare, { id: "a", photo: photo("a"), mask: null }, 0);
        expect(item).not.toHaveProperty("price");
        expect(item).not.toHaveProperty("purchaseDate");
        expect(item).not.toHaveProperty("hash");
        expect(item.uncut).toBe(true);
        expect(item.mask).toBeUndefined();
    });
});

describe("대기함에서 한 항목을 여럿으로 바꾸기(replaceInboxItem)", () => {
    beforeEach(() => inbox.items.clear());

    it("원래 항목은 사라지고 새 항목들이 들어간다", async () => {
        await inbox.items.put(source);
        await inbox.items.put({ ...source, id: "other", addedAt: 2000 });

        await replaceInboxItem("whole", [
            splitItem(source, { id: "a", photo: photo("a"), mask }, 0),
            splitItem(source, { id: "b", photo: photo("b"), mask }, 1),
        ]);

        const ids = (await inbox.items.orderBy("addedAt").toArray()).map((item) => item.id);
        expect(ids).toEqual(["a", "b", "other"]);
    });

    it("새 항목을 적지 못하면 원래 항목이 그대로 남는다", async () => {
        await inbox.items.put(source);
        // id 가 없는 항목은 저장소가 받아 주지 않는다
        const broken = {
            ...splitItem(source, { id: "a", photo: photo("a"), mask }, 0),
            id: undefined,
        } as unknown as InboxItem;

        await expect(replaceInboxItem("whole", [broken])).rejects.toThrow();

        expect((await inbox.items.toArray()).map((item) => item.id)).toEqual(["whole"]);
    });
});
