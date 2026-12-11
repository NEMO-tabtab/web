import { beforeEach, describe, expect, it } from "vitest";

import { db } from "./index";
import {
    EMPTY_COMMON,
    addInboxItem,
    countInboxItems,
    findSeen,
    inbox,
    listInboxItems,
    modifyInboxItem,
    readInboxCommon,
    rememberSeen,
    removeInboxItems,
    saveInboxCommon,
    updateInboxItem,
    type InboxItem,
} from "./inbox";

const item = (id: string, addedAt: number, overrides: Partial<InboxItem> = {}): InboxItem => ({
    id,
    photo: new Blob([id], { type: "image/jpeg" }),
    name: "",
    addedDay: "2026-12-01",
    addedAt,
    ...overrides,
});

const ids = async () => (await listInboxItems()).map((each) => each.id);

beforeEach(async () => {
    await Promise.all([inbox.items.clear(), inbox.common.clear(), inbox.seen.clear(), db.products.clear()]);
});

describe("등록 대기함", () => {
    it("넣은 순서대로 돌려주고, 사진과 적은 것이 남는다", async () => {
        await addInboxItem(item("b", 2));
        await addInboxItem(item("a", 1, { name: "키링" }));

        const [first] = await listInboxItems();

        expect(await ids()).toEqual(["a", "b"]);
        expect(first.name).toBe("키링");
        expect(await first.photo.text()).toBe("a");
        expect(await countInboxItems()).toBe(2);
    });

    it("뺀 항목은 늦게 도착한 수정이 되살리지 않는다", async () => {
        await addInboxItem(item("a", 1));
        await removeInboxItems(["a"]);

        await updateInboxItem("a", { name: "늦은 답" });

        expect(await ids()).toEqual([]);
    });

    it("지금 값을 보고 고친다. 뺀 항목은 생기지 않는다", async () => {
        await addInboxItem(item("a", 1, { name: "적은 이름" }));
        const fill = (each: InboxItem) => ({ name: each.name || "늦은 이름", aiNote: "답" });

        await modifyInboxItem("a", fill);
        await modifyInboxItem("없음", fill);

        expect(await listInboxItems()).toHaveLength(1);
        expect((await listInboxItems())[0]).toMatchObject({ name: "적은 이름", aiNote: "답" });
    });

    it("함께 넣을 값은 저장한 적이 없으면 비어 있다", async () => {
        expect(await readInboxCommon()).toEqual(EMPTY_COMMON);

        await saveInboxCommon({ price: "5000", purchasePlace: "홍대", seriesName: "" });

        expect(await readInboxCommon()).toEqual({ price: "5000", purchasePlace: "홍대", seriesName: "" });
    });

    it("기록한 사진의 해시를 기억한다", async () => {
        await rememberSeen([{ hash: "abc", productId: "p1" }]);

        expect(await findSeen("abc")).toEqual({ hash: "abc", productId: "p1" });
        expect(await findSeen("def")).toBeUndefined();
    });

    it("기록 DB 는 건드리지 않는다", async () => {
        await addInboxItem(item("a", 1));

        expect(await db.products.count()).toBe(0);
        // 2 는 찜 표를 더한 판이다(#217). 대기함 때문에 올라가지는 않는다
        expect(db.verno).toBe(2);
    });
});
