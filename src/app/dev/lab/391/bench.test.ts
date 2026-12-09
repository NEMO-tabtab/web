import { describe, expect, it } from "vitest";

import { DROPPED_MS, LINES_PER_ROW, ROW_COUNTS, scrollPosition, summarizeFrames } from "./bench";

describe("그리기 성능 요약 (#391)", () => {
    it("일정한 간격이면 평균·초당 횟수가 맞고 끊김이 없다", () => {
        const summary = summarizeFrames(Array.from({ length: 60 }, () => 16.7));
        expect(summary).toMatchObject({ frames: 60, averageMs: 16.7, p95Ms: 16.7, worstMs: 16.7, dropped: 0 });
        expect(summary?.fps).toBeCloseTo(59.9, 1);
    });

    it("느린 한 번이 가장 느린 값과 끊김으로 잡힌다", () => {
        const intervals = [...Array.from({ length: 19 }, () => 16), 120];
        const summary = summarizeFrames(intervals);
        expect(summary?.worstMs).toBe(120);
        expect(summary?.dropped).toBe(1);
        expect(summary?.p95Ms).toBe(120);
    });

    it("기준 시간과 같은 간격은 끊김으로 세지 않는다", () => {
        expect(summarizeFrames([DROPPED_MS, DROPPED_MS])?.dropped).toBe(0);
        expect(summarizeFrames([DROPPED_MS + 1])?.dropped).toBe(1);
    });

    it("쓸 수 없는 값은 건너뛰고, 아무것도 없으면 null 이다", () => {
        expect(summarizeFrames([])).toBeNull();
        expect(summarizeFrames([0, Number.NaN, -3])).toBeNull();
        expect(summarizeFrames([0, 20])?.frames).toBe(1);
    });
});

describe("스크롤 위치 (#391)", () => {
    it("내려갔다가 올라온다", () => {
        expect(scrollPosition(0, 1000)).toBe(0);
        expect(scrollPosition(500, 1000)).toBe(1);
        expect(scrollPosition(1000, 1000)).toBe(0);
        expect(scrollPosition(250, 1000)).toBeCloseTo(0.5, 5);
    });

    it("범위를 벗어난 시간과 0 길이는 안전하다", () => {
        expect(scrollPosition(-5, 1000)).toBe(0);
        expect(scrollPosition(5000, 1000)).toBe(0);
        expect(scrollPosition(10, 0)).toBe(0);
    });
});

describe("시험 설정 (#391)", () => {
    it("줄 수는 오름차순이고 한 줄에 선이 세 개다", () => {
        expect([...ROW_COUNTS]).toEqual([...ROW_COUNTS].sort((a, b) => a - b));
        expect(LINES_PER_ROW).toBe(3);
    });
});
