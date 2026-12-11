import { describe, expect, it } from "vitest";

import { EXPRESSION_IDS } from "@/lib/nemo/expressions";

import { FRAME_MS, HOLD_MS, NOD_FRAMES, NOD_MS, REDUCED_MARK_MS, nodFrameAt, saveMotionMs } from "./nod";

describe("네모 끄덕(#387)", () => {
    it("저장 뒤 기다리는 시간이 1초를 넘지 않는다 — 기록하는 흐름을 막지 않게", () => {
        expect(saveMotionMs(false)).toBe(NOD_MS + HOLD_MS);
        expect(saveMotionMs(false)).toBeLessThan(1000);
    });

    it("움직임 줄이기에서는 짧은 표시만큼만 기다린다", () => {
        expect(saveMotionMs(true)).toBe(REDUCED_MARK_MS);
    });

    it("시간에 따라 장면이 차례로 바뀌고, 끝나면 마지막 장면에 머문다", () => {
        expect(nodFrameAt(0)).toBe(NOD_FRAMES[0]);
        expect(nodFrameAt(FRAME_MS)).toBe(NOD_FRAMES[1]);
        expect(nodFrameAt(FRAME_MS * 2 + 1)).toBe(NOD_FRAMES[2]);
        expect(nodFrameAt(NOD_MS + 5000)).toBe(NOD_FRAMES[NOD_FRAMES.length - 1]);
        expect(nodFrameAt(-10)).toBe(NOD_FRAMES[0]);
    });

    it("캐릭터 원본에 있는 표정만 쓴다", () => {
        for (const frame of NOD_FRAMES) expect(EXPRESSION_IDS).toContain(frame.expression);
    });
});
