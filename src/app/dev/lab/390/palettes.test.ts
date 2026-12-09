import { describe, expect, it } from "vitest";

import { PAIRS, PALETTES, TOKENS, evaluate, failures, findPalette, resolveColors } from "./palettes";
import { parseHex } from "./contrast";

describe("색 후보 (#390)", () => {
    it("모든 색이 올바른 16진수다", () => {
        for (const palette of PALETTES) {
            for (const [name, value] of Object.entries(palette.colors)) {
                expect(parseHex(value as string), `${palette.id}.${name}`).not.toBeNull();
            }
        }
    });

    it("후보 이름이 겹치지 않고 지금이 첫째다", () => {
        const ids = PALETTES.map((palette) => palette.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids[0]).toBe("now");
    });

    it("제안은 순수한 흰색과 검정을 쓰지 않는다", () => {
        for (const id of ["a", "b"] as const) {
            const { paper, ink } = findPalette(id).colors;
            expect(paper.toLowerCase()).not.toBe("#ffffff");
            expect(ink.toLowerCase()).not.toBe("#000000");
        }
        expect(findPalette("now").colors.paper).toBe("#ffffff");
    });

    it("제안은 중간색 셋을 더하고, 지금에는 없다", () => {
        for (const token of ["sand", "stone", "inkMid"] as const) {
            expect(findPalette("now").colors[token]).toBeUndefined();
            expect(findPalette("a").colors[token]).toBeDefined();
            expect(findPalette("b").colors[token]).toBeDefined();
        }
    });

    it("없는 중간색은 가까운 색으로 채운다", () => {
        const resolved = resolveColors(findPalette("now"));
        expect(Object.keys(resolved).sort()).toEqual([...TOKENS].sort());
        expect(resolved.sand).toBe(findPalette("now").colors.cream);
    });
});

describe("글자 대비 표 (#390)", () => {
    it("짝의 이름이 겹치지 않는다", () => {
        const ids = PAIRS.map((pair) => pair.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it("지금의 색은 보조 글자와 오류 색이 본문 기준(4.5:1)에 못 미친다", () => {
        const failed = failures(evaluate(findPalette("now"))).map((result) => result.spec.id);
        expect(failed).toEqual(["soft", "soft-cream", "danger", "danger-cream", "danger-fill"]);
    });

    it("제안 A와 B는 모든 글자 짝이 기준을 넘는다", () => {
        for (const id of ["a", "b"] as const) {
            const failed = failures(evaluate(findPalette(id))).map((result) => result.spec.id);
            expect(failed, id).toEqual([]);
        }
    });

    it("새 중간색이 없는 후보는 그 짝을 비교하지 않는다", () => {
        const results = evaluate(findPalette("now"));
        const mid = results.find((result) => result.spec.id === "mid");
        expect(mid?.pass).toBeNull();
        expect(mid?.ratio).toBeNull();
    });

    it("옅은 선은 장식이라 미달로 세지 않는다", () => {
        for (const palette of PALETTES) {
            const line = evaluate(palette).find((result) => result.spec.id === "line");
            expect(line?.pass).toBe(false);
            expect(failures(evaluate(palette)).some((result) => result.spec.id === "line")).toBe(false);
        }
    });
});
