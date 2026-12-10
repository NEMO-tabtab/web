import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HOLD_MS, HOLD_SLOP, createLongPress } from "./longPress";

describe("꾹 누르기 알아보기", () => {
    const onStart = vi.fn();
    const onHold = vi.fn();
    const onEnd = vi.fn();
    const make = () => createLongPress({ onStart, onHold, onEnd });

    beforeEach(() => {
        vi.useFakeTimers();
        vi.clearAllMocks();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("그대로 누르고 있으면 한 번 알아보고, 떼면 held 로 끝난다", () => {
        const press = make();
        press.down(1, 100, 100);
        expect(onStart).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(HOLD_MS - 1);
        expect(onHold).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(onHold).toHaveBeenCalledTimes(1);
        press.up(1);
        expect(onEnd).toHaveBeenCalledWith("held");
    });

    it("짧게 눌렀다 떼면 tap 이고 알아보지 않는다", () => {
        const press = make();
        press.down(1, 100, 100);
        vi.advanceTimersByTime(HOLD_MS / 2);
        press.up(1);
        vi.advanceTimersByTime(HOLD_MS);
        expect(onEnd).toHaveBeenCalledWith("tap");
        expect(onHold).not.toHaveBeenCalled();
    });

    it("많이 움직이면 스크롤로 보고 그만둔다", () => {
        const press = make();
        press.down(1, 100, 100);
        press.move(1, 100, 100 + HOLD_SLOP + 1);
        vi.advanceTimersByTime(HOLD_MS);
        expect(onEnd).toHaveBeenCalledWith("moved");
        expect(onHold).not.toHaveBeenCalled();
    });

    it("손가락이 조금 떨려도 알아본다", () => {
        const press = make();
        press.down(1, 100, 100);
        press.move(1, 100 + HOLD_SLOP / 2, 100 + HOLD_SLOP / 2);
        vi.advanceTimersByTime(HOLD_MS);
        expect(onHold).toHaveBeenCalledTimes(1);
    });

    it("알아본 뒤에 움직여도 끊지 않는다", () => {
        const press = make();
        press.down(1, 100, 100);
        vi.advanceTimersByTime(HOLD_MS);
        press.move(1, 300, 300);
        expect(onEnd).not.toHaveBeenCalled();
        press.up(1);
        expect(onEnd).toHaveBeenCalledWith("held");
    });

    it("두 번째 손가락이 닿으면 그만둔다", () => {
        const press = make();
        press.down(1, 100, 100);
        press.down(2, 200, 200);
        vi.advanceTimersByTime(HOLD_MS);
        expect(onEnd).toHaveBeenCalledWith("cancelled");
        expect(onHold).not.toHaveBeenCalled();
    });

    it("브라우저가 누르기를 가져가면 그만둔다", () => {
        const press = make();
        press.down(1, 100, 100);
        press.cancel();
        vi.advanceTimersByTime(HOLD_MS);
        expect(onEnd).toHaveBeenCalledWith("cancelled");
        expect(onHold).not.toHaveBeenCalled();
    });

    it("다른 손가락의 움직임과 뗌은 무시한다", () => {
        const press = make();
        press.down(1, 100, 100);
        press.move(7, 400, 400);
        press.up(7);
        vi.advanceTimersByTime(HOLD_MS);
        expect(onHold).toHaveBeenCalledTimes(1);
        expect(onEnd).not.toHaveBeenCalled();
    });
});
