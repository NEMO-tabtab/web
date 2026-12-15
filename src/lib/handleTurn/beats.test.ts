import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
    AUTO_DROP_DELAY,
    AUTO_TICKS,
    AUTO_TURN_MS,
    DROP_IMPACT,
    DROP_LAND,
    DROP_MS,
    IMPACT_AT,
    LAND_AT,
    autoBeats,
    dropBeats,
} from "./beats";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

/** `@keyframes 이름 { … }` 의 안쪽 */
function keyframes(name: string): string {
    const start = css.indexOf(`@keyframes ${name}`);
    expect(start, `${name} 키프레임`).toBeGreaterThanOrEqual(0);
    const open = css.indexOf("{", start);
    let depth = 0;
    for (let i = open; i < css.length; i++) {
        if (css[i] === "{") depth++;
        if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
    }
    throw new Error(`${name} 키프레임이 닫히지 않았다`);
}

/** 키프레임의 단계들: `17%, 25% { … }` → { stops: [17, 25], body } */
function steps(name: string): { stops: number[]; body: string }[] {
    const found: { stops: number[]; body: string }[] = [];
    const re = /([\d.%,\s]+)\{([^}]*)\}/g;
    for (const match of keyframes(name).matchAll(re)) {
        const stops = match[1]
            .split(",")
            .map((part) => part.trim().replace("%", ""))
            .filter(Boolean)
            .map(Number);
        if (stops.length > 0 && stops.every(Number.isFinite)) found.push({ stops, body: match[2] });
    }
    return found;
}

describe("움직임의 박자가 CSS 와 같다", () => {
    it("캡슐의 길이와 지연, 손잡이의 길이", () => {
        expect(css).toMatch(
            new RegExp(
                `\\.gacha-capsule\\s*\\{\\s*animation:\\s*gacha-drop\\s+${DROP_MS}ms\\s+linear\\s+${AUTO_DROP_DELAY}ms`,
            ),
        );
        expect(css).toMatch(new RegExp(`\\.gacha-handle\\s*\\{\\s*animation:\\s*gacha-turn\\s+${AUTO_TURN_MS}ms`));
    });

    it("손잡이가 한 칸 도는 때(gacha-turn 에서 90°씩 처음 닿는 때)", () => {
        const reached = [90, 180, 270, 360].map((degrees) => {
            const step = steps("gacha-turn").find((each) => each.body.includes(`rotate(${degrees}deg)`));
            expect(step, `${degrees}°`).toBeDefined();
            return Math.min(...step!.stops) / 100;
        });
        expect(reached).toEqual([...AUTO_TICKS].map((fraction) => fraction));
    });

    it("캡슐이 바닥에 닿는 때와 내려앉아 멈추는 때(gacha-drop)", () => {
        const all = steps("gacha-drop");
        const impact = all.find(
            (each) => each.body.includes("var(--gacha-dy)") && each.body.includes("rotate(-60deg)"),
        );
        const land = all.find((each) => each.body.includes("rotate(-170deg)"));
        expect(impact?.stops).toEqual([DROP_IMPACT * 100]);
        expect(Math.min(...land!.stops) / 100).toBe(DROP_LAND);
    });
});

describe("박자표", () => {
    it("툭은 캡슐이 솟아난 지 395ms, 톡은 638ms 뒤다", () => {
        expect(IMPACT_AT).toBe(395);
        expect(LAND_AT).toBe(638);
        expect(dropBeats(40)).toEqual([
            { at: 435, kind: "impact" },
            { at: 678, kind: "land" },
            { at: 800, kind: "end" },
        ]);
    });

    it("혼자 도는 기계: 딸깍 네 번(마지막 표시) → 툭 → 톡 → 끝, 시간 순서", () => {
        const beats = autoBeats();
        expect(beats.map((beat) => beat.kind)).toEqual(["tick", "tick", "tick", "tick", "impact", "land", "end"]);
        expect(beats.filter((beat) => beat.kind === "tick").map((beat) => beat.at)).toEqual([170, 420, 670, 920]);
        expect(beats.filter((beat) => beat.last).map((beat) => beat.index)).toEqual([4]);
        expect(beats.map((beat) => beat.at)).toEqual([...beats.map((beat) => beat.at)].sort((a, b) => a - b));
        expect(beats.at(-1)?.at).toBe(AUTO_DROP_DELAY + DROP_MS);
    });
});
