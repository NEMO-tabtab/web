import { describe, expect, it } from "vitest";

import { isStorageFull, saveFailureMessage } from "./saveFailure";

/** 브라우저와 Dexie가 던지는 오류의 모양만 흉내 낸다 */
const named = (name: string, inner?: unknown) => Object.assign(new Error(name), { name, inner });

describe("저장 공간이 모자란 오류를 알아본다 (#99)", () => {
    it("브라우저의 QuotaExceededError", () => {
        expect(isStorageFull(named("QuotaExceededError"))).toBe(true);
    });

    it("끊긴 거래 안에 담긴 QuotaExceededError", () => {
        expect(isStorageFull(named("AbortError", named("QuotaExceededError")))).toBe(true);
    });

    it("다른 오류와 오류가 아닌 값은 아니다", () => {
        expect(isStorageFull(named("AbortError"))).toBe(false);
        expect(isStorageFull(new Error("boom"))).toBe(false);
        expect(isStorageFull("QuotaExceededError")).toBe(false);
        expect(isStorageFull(null)).toBe(false);
        expect(isStorageFull(undefined)).toBe(false);
    });

    it("서로를 가리키는 오류에서도 끝난다", () => {
        const a = named("AbortError") as Error & { inner?: unknown };
        a.inner = a;
        expect(isStorageFull(a)).toBe(false);
    });
});

describe("실패를 알리는 말 (#99)", () => {
    const messages = [
        saveFailureMessage("add", new Error("boom")),
        saveFailureMessage("edit", new Error("boom")),
        saveFailureMessage("delete", new Error("boom")),
        saveFailureMessage("add", named("QuotaExceededError")),
        saveFailureMessage("edit", named("AbortError", named("QuotaExceededError"))),
    ];

    it("등록·수정·삭제를 가려 말한다", () => {
        expect(messages[0]).toContain("등록하지 못했어요");
        expect(messages[1]).toContain("저장하지 못했어요");
        expect(messages[2]).toContain("지우지 못했어요");
    });

    it("저장 공간이 모자라면 그 까닭을 말한다", () => {
        expect(messages[3]).toContain("저장 공간");
        expect(messages[4]).toContain("저장 공간");
        // 지우는 데는 공간이 들지 않는다 — 공간 탓을 하지 않는다
        expect(saveFailureMessage("delete", named("QuotaExceededError"))).not.toContain("저장 공간");
    });

    it("해요체로 쓰고, 다음에 할 일을 붙인다 (U7)", () => {
        for (const message of messages) {
            expect(message).toMatch(/주세요\.$/);
            expect(message).not.toMatch(/습니다|실패/);
        }
    });
});
