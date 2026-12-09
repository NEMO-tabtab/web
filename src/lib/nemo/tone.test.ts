import { describe, expect, it } from "vitest";

import { composeSymbol } from "./compose";
import { COLORS } from "./geometry";
import { fillFor, lineColorFor } from "./tone";

describe("그림을 칠하는 방식 (tone)", () => {
    it("line 은 원본 색 그대로다", () => {
        expect(fillFor("paper", "line")).toBe("paper");
        expect(fillFor("ink", "line")).toBe("ink");
        expect(lineColorFor("line")).toBe(COLORS.ink);
    });

    it("ink 는 먹과 종이를 서로 바꾼다 — 몸은 먹 바탕, 눈은 흰 점, 선은 흰 선", () => {
        expect(fillFor("paper", "ink")).toBe("ink");
        expect(fillFor("ink", "ink")).toBe("paper");
        expect(lineColorFor("ink")).toBe(COLORS.paper);
    });

    it("볼터치와 옅은 면은 어느 방식에서도 그대로다", () => {
        for (const tone of ["line", "ink"] as const) {
            expect(fillFor("cheek", tone)).toBe("cheek");
            expect(fillFor("cheek2", tone)).toBe("cheek2");
            expect(fillFor("cream", tone)).toBe("cream");
        }
    });

    it("채우지 않는 획은 채우지 않은 채로 둔다", () => {
        expect(fillFor(undefined, "ink")).toBeUndefined();
    });

    it("그림(패스)은 바뀌지 않고 색만 바뀐다 — 심볼의 몸은 종이로 채웠던 것이 먹으로 채워진다", () => {
        const body = composeSymbol().layers[0].strokes.find((stroke) => stroke.fill === "paper");
        expect(body).toBeDefined();
        expect(fillFor(body?.fill, "ink")).toBe("ink");
    });
});
