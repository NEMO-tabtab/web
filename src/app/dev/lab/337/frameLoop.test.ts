import { describe, expect, it } from "vitest";

import { createFrameLoop } from "./frameLoop";

/** 갱신 시각마다 예약된 콜백을 한 번에 돌리는 가짜 브라우저 */
function fakeBrowser() {
    let next = 1;
    const pending = new Map<number, (now: number) => void>();
    let now = 0;
    return {
        deps: {
            request: (callback: (now: number) => void) => {
                const handle = next++;
                pending.set(handle, callback);
                return handle;
            },
            cancel: (handle: number) => void pending.delete(handle),
        },
        /** 다음 화면 갱신 — 그때 예약돼 있던 콜백을 모두 돌린다. 돌린 콜백 수를 돌려준다 */
        frame() {
            now += 16;
            const callbacks = [...pending.values()];
            pending.clear();
            for (const callback of callbacks) callback(now);
            return callbacks.length;
        },
        get pending() {
            return pending.size;
        },
    };
}

describe("그리기 반복(#342)", () => {
    it("여러 번 요청해도 예약은 하나다", () => {
        const browser = fakeBrowser();
        const loop = createFrameLoop(() => false, browser.deps);
        loop.invalidate();
        loop.invalidate();
        loop.invalidate();
        expect(browser.pending).toBe(1);
    });

    it("그리는 중에 들어온 요청은 끝난 뒤 한 번으로 합쳐진다 — 카메라가 움직였다는 알림이 반복 안에서 나는 경우", () => {
        const browser = fakeBrowser();
        let renders = 0;
        // 그리는 도중 카메라 알림이 세 번 나고(처리기가 invalidate 를 부른다), 움직임이 남아 있어 이어서 그린다
        const loop = createFrameLoop(() => {
            renders++;
            loop.invalidate();
            loop.invalidate();
            loop.invalidate();
            return true;
        }, browser.deps);
        loop.invalidate();

        // 100번 갱신해도 매번 콜백은 하나, 그리기도 한 번이다
        for (let i = 0; i < 100; i++) expect(browser.frame()).toBe(1);
        expect(renders).toBe(100);
        expect(browser.pending).toBe(1);
    });

    it("이어서 그리라고 하지 않으면 멈춘다", () => {
        const browser = fakeBrowser();
        let renders = 0;
        const loop = createFrameLoop(() => {
            renders++;
            return renders < 3;
        }, browser.deps);
        loop.invalidate();
        for (let i = 0; i < 10; i++) browser.frame();
        expect(renders).toBe(3);
        expect(browser.pending).toBe(0);
    });

    it("멈춘 뒤에 다시 요청하면 다시 돈다", () => {
        const browser = fakeBrowser();
        let renders = 0;
        const loop = createFrameLoop(() => {
            renders++;
            return false;
        }, browser.deps);
        loop.invalidate();
        browser.frame();
        loop.invalidate();
        browser.frame();
        expect(renders).toBe(2);
    });

    it("그리는 중에 들어온 요청은 이어서 그리라고 하지 않아도 잃어버리지 않는다", () => {
        const browser = fakeBrowser();
        let renders = 0;
        const loop = createFrameLoop(() => {
            renders++;
            if (renders === 1) loop.invalidate();
            return false;
        }, browser.deps);
        loop.invalidate();
        browser.frame();
        browser.frame();
        expect(renders).toBe(2);
    });

    it("취소하면 예약이 사라진다", () => {
        const browser = fakeBrowser();
        let renders = 0;
        const loop = createFrameLoop(() => {
            renders++;
            return true;
        }, browser.deps);
        loop.invalidate();
        loop.cancel();
        expect(browser.pending).toBe(0);
        browser.frame();
        expect(renders).toBe(0);
    });

    it("그리다 오류가 나도 반복이 멈춰 버리지 않고 오류는 그대로 올라온다", () => {
        const browser = fakeBrowser();
        const loop = createFrameLoop(() => {
            throw new Error("boom");
        }, browser.deps);
        loop.invalidate();
        expect(() => browser.frame()).toThrow("boom");
        // 다시 요청하면 예약된다
        loop.invalidate();
        expect(browser.pending).toBe(1);
    });
});
