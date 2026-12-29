import { describe, expect, it } from "vitest";

import { POSES } from "@/lib/nemo/poses";

import { CALM_FRAMES, CATCH_FPS, CATCH_FRAMES, CATCH_FRAME_MS, catchDuration, catchFrames } from "./shutterCatch";

describe("찍은 순간의 움직임", () => {
    it("저프레임이다 — 초당 10장을 넘지 않고, 장면은 5~8장이다", () => {
        expect(CATCH_FPS).toBeLessThanOrEqual(10);
        expect(CATCH_FRAME_MS).toBe(125);
        expect(CATCH_FRAMES.length).toBeGreaterThanOrEqual(5);
        expect(CATCH_FRAMES.length).toBeLessThanOrEqual(8);
    });

    it("셔터를 이어서 눌러도 답답하지 않게 1초 안에 끝난다", () => {
        expect(catchDuration(CATCH_FRAMES)).toBeLessThanOrEqual(1000);
        expect(catchDuration(CALM_FRAMES)).toBeLessThanOrEqual(1000);
    });

    it("번쩍으로 시작하고, 찍은 사진이 먼저 보인 다음 네모가 두 손으로 붙잡는다", () => {
        expect(CATCH_FRAMES[0].flash).toBe(true);
        const firstCard = CATCH_FRAMES.findIndex((frame) => frame.card);
        const firstHold = CATCH_FRAMES.findIndex((frame) => frame.nemo?.pose === "catch");
        expect(firstCard).toBeGreaterThan(0);
        expect(firstHold).toBeGreaterThan(firstCard);
        // 붙잡은 장면에서는 카드가 사라진다 — 사진은 네모의 손에 있다
        expect(CATCH_FRAMES[firstHold].card).toBeUndefined();
    });

    it("마지막 장면에서는 네모가 내려가고 있다", () => {
        const last = CATCH_FRAMES[CATCH_FRAMES.length - 1];
        expect(last.flash).toBeUndefined();
        expect(last.nemo?.rise).toBeLessThan(1);
        expect(last.card).toBeUndefined();
    });

    it("장면의 자세는 모두 네모 원본에 있고, 값이 화면 안에 있다", () => {
        for (const frame of [...CATCH_FRAMES, ...CALM_FRAMES]) {
            if (frame.card) {
                expect(frame.card.scale).toBeGreaterThan(0);
                expect(frame.card.scale).toBeLessThanOrEqual(1);
                expect(frame.card.y).toBeGreaterThanOrEqual(0);
                expect(frame.card.y).toBeLessThanOrEqual(1);
            }
            if (frame.nemo) {
                expect(Object.keys(POSES)).toContain(frame.nemo.pose);
                expect(frame.nemo.rise).toBeGreaterThan(0);
                expect(frame.nemo.rise).toBeLessThanOrEqual(1.1);
            }
        }
    });

    it("모션 줄이기에서는 끊어 보여 주지 않고 멈춘 그림 한 장이다", () => {
        expect(catchFrames(true)).toBe(CALM_FRAMES);
        expect(catchFrames(false)).toBe(CATCH_FRAMES);
        expect(CALM_FRAMES).toHaveLength(1);
        expect(CALM_FRAMES[0].nemo?.pose).toBe("catch");
        expect(CALM_FRAMES[0].flash).toBeUndefined();
    });
});
