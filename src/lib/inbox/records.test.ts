import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { inbox, rememberSeen, type InboxItem } from "@/lib/db/inbox";
import { createProduct, deleteProduct } from "@/lib/db/products";
import type { QuickCommon } from "@/lib/quickAdd";

import { inboxRecords, needsName } from "./records";
import { findWarnings } from "./warnings";

const item = (id: string, overrides: Partial<InboxItem> = {}): InboxItem => ({
    id,
    photo: new Blob([id], { type: "image/jpeg" }),
    name: "",
    addedDay: "2026-11-28",
    addedAt: 1,
    ...overrides,
});

const common = (overrides: Partial<QuickCommon> = {}): QuickCommon => ({
    price: "5000",
    purchasePlace: "홍대",
    category: "기타",
    ...overrides,
});

const record = (draft: InboxItem, shared = common()) => inboxRecords([draft], shared)[0];

describe("대기 항목 → 기록", () => {
    it("대기 항목의 id 로, 넣은 날을 구매일로, 함께 넣는 값을 담는다", () => {
        const { id, input, photos } = record(item("a", { name: "키링" }));

        expect(id).toBe("a");
        expect(input).toMatchObject({ name: "키링", price: 5000, purchasePlace: "홍대", purchaseDate: "2026-11-28" });
        expect(photos).toHaveLength(1);
    });

    it("항목에 따로 적은 값·구매일이 먼저다", () => {
        const { input } = record(item("a", { price: "300", purchaseDate: "2026-10-01" }));

        expect(input).toMatchObject({ price: 300, purchaseDate: "2026-10-01" });
    });

    it("바코드·브랜드를 담고, AI 는 비어 있는 브랜드만 채운다", () => {
        const { input } = record(
            item("a", {
                barcode: "4901234567894",
                brandName: "반다이",
                fill: { name: "키링", brandName: "다른 곳", category: "키링" },
            }),
        );

        expect(input).toMatchObject({ barcode: "4901234567894", brandName: "반다이", category: "키링" });
    });

    it("시리즈를 골랐으면 저절로 채운 이름은 종류로 쓰지 않고, 직접 적은 이름은 쓴다", () => {
        const shared = common({ seriesName: "고양이 3탄" });

        const auto = record(item("a", { name: "바코드 이름", autoName: "바코드 이름" }), shared);
        const typed = record(item("b", { name: "삼색", autoName: "바코드 이름" }), shared);

        expect(auto.input.name).toBe("고양이 3탄");
        expect(auto.input.catalog?.variantName).toBeNull();
        expect(typed.input.catalog?.variantName).toBe("삼색");
    });

    it("사진을 남기지 않기로 하면 사진 없이 저장하고, 이름이 없으면 적어 달라고 한다", () => {
        const hidden = item("a", { keepPhoto: false });

        expect(record(hidden).photos).toEqual([]);
        expect(needsName(hidden, "")).toBe(true);
        expect(needsName(hidden, "고양이 3탄")).toBe(false);
        expect(needsName({ ...hidden, name: "주문한 피규어" }, "")).toBe(false);
        expect(needsName(item("b"), "")).toBe(false);
    });
});

describe("이미 있는 것 같다는 알림", () => {
    beforeEach(async () => {
        await Promise.all([db.products.clear(), db.images.clear(), inbox.seen.clear()]);
    });

    const save = (id: string, barcode = "") =>
        createProduct({ ...record(item(id, { name: "키링" })).input, barcode }, [], id);

    it("대기함 안의 같은 사진은 뒤의 것에만 알린다", async () => {
        const warnings = await findWarnings([item("a", { hash: "h" }), item("b", { hash: "h" })]);

        expect(Object.keys(warnings)).toEqual(["b"]);
    });

    it("전에 기록한 사진을 알리되, 지운 기록이면 알리지 않는다", async () => {
        await save("p1");
        await rememberSeen([{ hash: "h", productId: "p1" }]);

        expect(await findWarnings([item("a", { hash: "h" })])).toEqual({ a: ["전에 기록한 사진이에요."] });

        await deleteProduct("p1");
        expect(await findWarnings([item("a", { hash: "h" })])).toEqual({});
    });

    it("같은 바코드의 물건이 있으면 이름과 함께 알린다", async () => {
        await save("p1", "4901234567894");

        expect(await findWarnings([item("a", { barcode: "4901234567894" })])).toEqual({
            a: ["같은 바코드의 물건이 있어요: 키링"],
        });
    });
});
