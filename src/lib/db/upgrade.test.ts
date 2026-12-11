import Dexie from "dexie";
import { describe, expect, it } from "vitest";

import { db } from "./index";

/*
 * 저장 구조를 올릴 때(R1) 이미 쓰고 있는 기기의 기록이 그대로인지 본다.
 * 1판은 배포된 모양 그대로 적는다 — 여기를 지금 코드에 맞춰 고치면 시험의 뜻이 없다.
 */
const openVersion1 = async () => {
    const old = new Dexie("nemo");
    old.version(1).stores({
        products: "id, createdAt, barcode",
        images: "id, productId, [productId+order]",
    });
    await old.open();
    return old;
};

describe("기기 저장소 1판 → 2판 (#217)", () => {
    it("1판에 담긴 물건과 사진이 그대로이고, 빈 찜 표가 생긴다", async () => {
        const old = await openVersion1();
        await old.table("products").add({ id: "p1", name: "예전 굿즈", createdAt: 1, barcode: "", deletedAt: null });
        await old.table("images").add({ id: "i1", productId: "p1", order: 0, createdAt: 1 });
        old.close();

        await db.open();

        expect(db.verno).toBe(2);
        expect(await db.products.get("p1")).toMatchObject({ name: "예전 굿즈" });
        expect(await db.images.get("i1")).toMatchObject({ productId: "p1" });
        expect(await db.wishes.count()).toBe(0);
        db.close();
    });

    it("앱을 앞 버전으로 되돌려도 2판 기기에서 물건이 읽힌다", async () => {
        const old = await openVersion1();

        expect(await old.table("products").get("p1")).toMatchObject({ name: "예전 굿즈" });
        old.close();
    });
});
