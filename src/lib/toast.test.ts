import { afterEach, describe, expect, it, vi } from "vitest";

import { TOAST_EVENT, TOAST_MAX_MS, TOAST_MS, showToast, toastDuration } from "./toast";

describe("짧은 알림", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("알림 글을 담은 이벤트를 보낸다", () => {
        const target = new EventTarget();
        vi.stubGlobal("window", target);
        const seen: string[] = [];
        target.addEventListener(TOAST_EVENT, (event) => seen.push((event as CustomEvent<string>).detail));
        showToast("지웠어요");
        expect(seen).toEqual(["지웠어요"]);
    });

    it("서버에서 불러도 오류가 나지 않는다", () => {
        vi.stubGlobal("window", undefined);
        expect(() => showToast("지웠어요")).not.toThrow();
    });
});

describe("알림이 머무는 시간 (#99)", () => {
    it("짧은 말은 전과 같이 1.8초다", () => {
        expect(toastDuration("지웠어요")).toBe(TOAST_MS);
        expect(toastDuration("")).toBe(TOAST_MS);
    });

    it("문장은 읽을 수 있게 더 오래 둔다", () => {
        const sentence = "지우지 못했어요. 다시 열어 지워 주세요.";
        expect(toastDuration(sentence)).toBeGreaterThan(3000);
        expect(toastDuration(sentence)).toBeLessThan(4500);
        expect(toastDuration(sentence + sentence)).toBeGreaterThan(toastDuration(sentence));
    });

    it("아무리 길어도 6초를 넘지 않는다", () => {
        expect(toastDuration("가".repeat(500))).toBe(TOAST_MAX_MS);
    });
});
