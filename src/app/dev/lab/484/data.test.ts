import { describe, expect, it } from "vitest";

import { COUNT_CHOICES, SAMPLES, pickSamples } from "./data";

describe("견본 물건", () => {
    it("아이디가 겹치지 않고 이름과 시리즈가 있다", () => {
        expect(new Set(SAMPLES.map((each) => each.id)).size).toBe(SAMPLES.length);
        for (const sample of SAMPLES) {
            expect(sample.name, sample.id).not.toBe("");
            expect(sample.series, sample.id).not.toBe("");
            expect(sample.price, sample.id).toBeGreaterThan(0);
        }
    });

    it("pickSamples 는 앞에서부터 고르고 범위를 넘지 않는다", () => {
        expect(pickSamples(0)).toEqual([]);
        expect(pickSamples(3).map((each) => each.id)).toEqual(["s01", "s02", "s03"]);
        expect(pickSamples(99)).toHaveLength(SAMPLES.length);
        expect(pickSamples(-4)).toEqual([]);
    });

    it("고르는 칸이 견본 수를 넘지 않는다", () => {
        for (const choice of COUNT_CHOICES) expect(choice).toBeLessThanOrEqual(SAMPLES.length);
    });
});
