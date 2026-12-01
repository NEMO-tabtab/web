import { beforeEach, describe, expect, it } from "vitest";

import { inbox, listInboxItems } from "@/lib/db/inbox";

import { intakePhotos, readPendingIntake, subscribeIntake, type IntakeEvent } from "./intake";

const photo = (text: string) => new Blob([text], { type: "image/jpeg" });
const compress = async (file: Blob) => file;
const texts = async () => Promise.all((await listInboxItems()).map((item) => item.photo.text()));

beforeEach(() => inbox.items.clear());

describe("대기함에 담기", () => {
    it("고른 순서대로 담고, 넣은 날을 적는다", async () => {
        const noon = new Date(2026, 11, 1, 12).getTime();

        await intakePhotos([photo("a"), photo("b")], { compress, now: () => noon });

        expect(await texts()).toEqual(["a", "b"]);
        expect((await listInboxItems()).map((item) => item.addedDay)).toEqual(["2026-12-01", "2026-12-01"]);
        expect(readPendingIntake()).toBe(0);
    });

    it("담는 동안의 수를 알리고, 담긴 것을 하나씩 알린다", async () => {
        const events: (IntakeEvent["kind"] | number)[] = [];
        const stop = subscribeIntake((event) => events.push(event.kind === "added" ? "added" : readPendingIntake()));

        await intakePhotos([photo("a"), photo("b")], { compress });
        stop();

        expect(events).toEqual([2, "added", 1, "added", 0]);
    });

    it("한 장이 실패해도 나머지는 담는다", async () => {
        await intakePhotos([photo("broken"), photo("ok")], {
            compress: async (file) => {
                if ((await file.text()) === "broken") throw new Error("못 읽음");
                return file;
            },
        });

        expect(await texts()).toEqual(["ok"]);
        expect(readPendingIntake()).toBe(0);
    });
});
