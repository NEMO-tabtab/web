import { beforeEach, describe, expect, it } from "vitest";

import { inbox, listInboxItems } from "@/lib/db/inbox";

import { intakePhotos, readPendingIntake, subscribeIntake, type IntakeEvent } from "./intake";

const photo = (text: string) => new Blob([text], { type: "image/jpeg" });
const compress = async (file: Blob) => file;
const plain = { compress, hash: async () => "h", readBarcode: async () => null };
const texts = async () => Promise.all((await listInboxItems()).map((item) => item.photo.text()));

beforeEach(() => inbox.items.clear());

describe("대기함에 담기", () => {
    it("고른 순서대로 담고, 넣은 날을 적는다", async () => {
        const noon = new Date(2026, 11, 1, 12).getTime();

        await intakePhotos([photo("a"), photo("b")], { ...plain, now: () => noon });

        expect(await texts()).toEqual(["a", "b"]);
        expect((await listInboxItems()).map((item) => item.addedDay)).toEqual(["2026-12-01", "2026-12-01"]);
        expect(readPendingIntake()).toBe(0);
    });

    it("담는 동안의 수를 알리고, 담긴 것을 하나씩 알린다", async () => {
        const events: (IntakeEvent["kind"] | number)[] = [];
        const stop = subscribeIntake((event) => events.push(event.kind === "added" ? "added" : readPendingIntake()));

        await intakePhotos([photo("a"), photo("b")], plain);
        stop();

        expect(events).toEqual([2, "added", 1, "added", 0]);
    });

    it("한 장이 실패해도 나머지는 담는다", async () => {
        await intakePhotos([photo("broken"), photo("ok")], {
            ...plain,
            compress: async (file) => {
                if ((await file.text()) === "broken") throw new Error("못 읽음");
                return file;
            },
        });

        expect(await texts()).toEqual(["ok"]);
        expect(readPendingIntake()).toBe(0);
    });
});

describe("담으면서 읽는 것", () => {
    const code = "4901234567894";
    const readBarcode = async () => code;

    it("해시와 바코드를 담고, 번호로 찾은 이름·브랜드를 채운다", async () => {
        const looked: string[] = [];

        await intakePhotos([photo("a")], {
            ...plain,
            readBarcode,
            lookup: async (barcode) => {
                looked.push(barcode);
                return { name: "고양이 마스코트", brandName: "반다이" };
            },
        });

        expect(looked).toEqual([code]);
        expect((await listInboxItems())[0]).toMatchObject({
            hash: "h",
            barcode: code,
            name: "고양이 마스코트",
            autoName: "고양이 마스코트",
            brandName: "반다이",
        });
    });

    it("조회에 실패해도 사진과 바코드는 남는다", async () => {
        await intakePhotos([photo("a")], {
            ...plain,
            readBarcode,
            lookup: async () => {
                throw new Error("오프라인");
            },
        });

        expect((await listInboxItems())[0]).toMatchObject({ barcode: code, name: "" });
    });

    it("해시나 바코드를 읽지 못해도 담는다", async () => {
        const fail = async () => {
            throw new Error("못 함");
        };

        await intakePhotos([photo("a")], { compress, hash: fail, readBarcode: fail });

        expect(await texts()).toEqual(["a"]);
    });

    it("그 사이에 적은 이름은 조회 결과가 덮지 않는다", async () => {
        await intakePhotos([photo("a")], {
            ...plain,
            readBarcode,
            lookup: async () => {
                const [item] = await listInboxItems();
                await inbox.items.update(item.id, { name: "내가 적은 이름" });
                return { name: "서버 이름" };
            },
        });

        expect((await listInboxItems())[0].name).toBe("내가 적은 이름");
    });
});
