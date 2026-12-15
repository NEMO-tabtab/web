import { afterEach, describe, expect, it, vi } from "vitest";

import { HAPTIC_MS, hapticFor, hapticsSupported, vibrate } from "./haptics";
import { SOUNDS } from "./sound";

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("진동 지원 여부", () => {
    it("진동 기능이 없는 기기(navigator.vibrate 가 없다)에서는 지원하지 않는다고 답하고 아무 일도 없다", () => {
        vi.stubGlobal("navigator", {});
        expect(hapticsSupported()).toBe(false);
        expect(vibrate(10)).toBe(false);
    });

    it("navigator 자체가 없는 곳(서버에서 그릴 때)에서도 오류가 나지 않는다", () => {
        vi.stubGlobal("navigator", undefined);
        expect(hapticsSupported()).toBe(false);
        expect(vibrate([10, 20])).toBe(false);
    });

    it("지원하는 기기에서는 길이(ms)나 묶음을 그대로 넘긴다", () => {
        const spy = vi.fn(() => true);
        vi.stubGlobal("navigator", { vibrate: spy });
        expect(hapticsSupported()).toBe(true);
        expect(vibrate(10)).toBe(true);
        expect(vibrate(HAPTIC_MS.open)).toBe(true);
        expect(spy).toHaveBeenNthCalledWith(1, 10);
        expect(spy).toHaveBeenNthCalledWith(2, [12, 40, 20]);
    });

    it("브라우저가 거절하거나 오류를 내도 false 로 끝난다", () => {
        vi.stubGlobal("navigator", { vibrate: () => false });
        expect(vibrate(10)).toBe(false);
        vi.stubGlobal("navigator", {
            vibrate: () => {
                throw new Error("blocked");
            },
        });
        expect(vibrate(10)).toBe(false);
    });
});

describe("진동의 모양", () => {
    it("소리마다 진동이 있고, 모두 짧다(합쳐서 0.1초 안)", () => {
        for (const sound of SOUNDS) {
            const pattern = hapticFor(sound.id);
            const total = typeof pattern === "number" ? pattern : pattern.reduce((sum, ms) => sum + ms, 0);
            expect(total, sound.id).toBeGreaterThan(0);
            expect(total, sound.id).toBeLessThanOrEqual(100);
        }
    });

    it("한 칸은 약하게, 마지막 칸은 더 세게, 뒤로 돌릴 때는 가장 약하게", () => {
        const tick = hapticFor("tick") as number;
        const last = hapticFor("tick", { last: true }) as number;
        const back = hapticFor("tick", { back: true, last: true }) as number;
        expect(last).toBeGreaterThan(tick);
        expect(back).toBeLessThan(tick);
    });

    it("캡슐이 바닥에 닿는 진동이 가장 강하다", () => {
        const drop = hapticFor("drop") as number;
        for (const id of ["tick", "coin", "land", "locked"] as const) {
            expect(drop, id).toBeGreaterThan(hapticFor(id) as number);
        }
    });
});
