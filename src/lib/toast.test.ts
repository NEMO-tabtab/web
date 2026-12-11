import { afterEach, describe, expect, it, vi } from "vitest";

import { TOAST_EVENT, showToast } from "./toast";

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
