import { describe, expect, it } from "vitest";

import { GACHA_CSS, MACHINE_BEATS, OPEN_BEATS, ROLL_BEATS } from "./gachaStyles";
import { QUICK_MS, MOTIONS, motionInfo } from "./motions";
import { LAB_CSS } from "./styles";

const ALL_CSS = `${LAB_CSS}\n${GACHA_CSS}`;

/** `@keyframes 이름` 의 이름들 */
const keyframeNames = (css: string): string[] => [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((match) => match[1]);

/** `animation: 이름 …` 이 부르는 이름들 */
const calledNames = (css: string): string[] => [...css.matchAll(/animation:\s*([\w-]+)/g)].map((match) => match[1]);

/** animation 선언에서 느리게 보기 값을 곱하지 않은 시간(예: 300ms)을 모은다 */
const bareTimes = (css: string): string[] =>
    [...css.matchAll(/animation:([^;]*);/g)].flatMap((match) =>
        [...match[1].replace(/calc\(\s*[\d.]+ms \* var\(--lab-slow\)\s*\)/g, "").matchAll(/[\d.]+m?s\b/g)].map(
            (found) => found[0],
        ),
    );

describe("가챠 움직임의 박자", () => {
    it("기계 장면: 캡슐이 떨어지는 때가 끝이고, 앞 박자가 뒤 박자를 앞서며, 소리말이 움직임 안에 든다", () => {
        for (const id of ["lever", "coin"] as const) {
            const beats = MACHINE_BEATS[id];
            const total = motionInfo(id).durationMs;
            expect(beats.dropAt + beats.dropMs, id).toBe(total);
            expect(beats.turnAt + beats.turnMs, id).toBeLessThanOrEqual(beats.dropAt + 60);
            expect(beats.leadAt, id).toBeLessThan(beats.soundAt);
            expect(beats.soundAt, id).toBeLessThan(total);
        }
        // 동전은 손잡이가 돌기 전에 들어간다
        expect(MACHINE_BEATS.coin.coinAt + MACHINE_BEATS.coin.coinMs).toBeLessThanOrEqual(MACHINE_BEATS.coin.turnAt);
    });

    it("캡슐 딸깍: 카드가 올라오는 시간이 움직임의 끝이고, 열린 뒤에 소리말이 나온다", () => {
        expect(OPEN_BEATS.openAt + OPEN_BEATS.cardMs).toBe(motionInfo("open").durationMs);
        expect(OPEN_BEATS.soundAt).toBe(OPEN_BEATS.openAt);
        expect(OPEN_BEATS.wiggleAt + OPEN_BEATS.wiggleMs).toBeLessThanOrEqual(OPEN_BEATS.openAt);
    });

    it("데굴 담기: 굴러온 뒤에 더미가 흔들리고 개수가 바뀐다", () => {
        const total = motionInfo("roll").durationMs;
        expect(ROLL_BEATS.rollAt).toBeLessThan(ROLL_BEATS.hitAt);
        expect(ROLL_BEATS.hitAt).toBeLessThanOrEqual(ROLL_BEATS.countAt);
        expect(ROLL_BEATS.countAt).toBeLessThan(total);
        expect(ROLL_BEATS.leadAt).toBeLessThan(ROLL_BEATS.soundAt);
    });
});

describe("가챠 움직임의 CSS", () => {
    it("가챠 움직임마다 무대의 규칙과 연속 저장 칸의 규칙이 있다", () => {
        for (const motion of MOTIONS.filter((item) => item.group === "gacha")) {
            expect(GACHA_CSS, motion.id).toContain(`[data-motion="${motion.id}"] .lab387-g-layer`);
            expect(GACHA_CSS, motion.id).toContain(`[data-motion="${motion.id}"] .lab387-qtile`);
        }
    });

    it("움직임은 움직임 줄이기가 아닐 때, 저장을 누른 뒤에만 돈다", () => {
        const rules = GACHA_CSS.split("\n").filter((line) => /^\[data-reduced="no"\]\[data-run="on"\]/.test(line));
        expect(rules.length).toBeGreaterThan(10);
        // 장면 안의 요소(.lab387-m-*, -o-, -r-, -g-)에 거는 animation 은 모두 그 조건 아래에 있다
        for (const line of GACHA_CSS.split("\n")) {
            if (/^\.lab387-(m|o|r|g)-[\w-]+[^{]*\{[^}]*animation:/.test(line)) {
                throw new Error(`저장 전에도 도는 규칙: ${line.slice(0, 80)}`);
            }
        }
    });

    it("부르는 키프레임이 모두 정의돼 있고, 키프레임 이름이 겹치지 않는다", () => {
        const defined = keyframeNames(ALL_CSS);
        expect(new Set(defined).size, "같은 이름의 키프레임이 둘 이상").toBe(defined.length);
        for (const name of new Set(calledNames(ALL_CSS))) {
            if (name === "none") continue; // 움직임 줄이기에서 모든 움직임을 끄는 `animation: none`
            expect(defined, `${name} 이 정의돼 있지 않다`).toContain(name);
        }
    });

    it("키프레임의 퍼센트가 0~100 안이다", () => {
        const percents = [...GACHA_CSS.matchAll(/(?:^|[\s,{])(\d+(?:\.\d+)?)%\s*[,{]/gm)].map((match) =>
            Number(match[1]),
        );
        expect(percents.length).toBeGreaterThan(40);
        for (const value of percents) {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(100);
        }
    });

    it("느리게 보기: animation 의 시간은 모두 느리게 보기 값을 곱하고, 연속 저장은 짧다", () => {
        // 걸러내는 방법이 맞는지 — 곱하지 않은 시간은 잡아내고, 곱한 시간은 지나간다
        expect(bareTimes("animation: lab387-word 300ms ease-out both;")).toEqual(["300ms"]);
        expect(bareTimes("animation: lab387-word calc(300ms * var(--lab-slow)) ease-out both;")).toEqual([]);

        expect(bareTimes(GACHA_CSS)).toEqual([]);
        expect(QUICK_MS).toBeLessThan(motionInfo("lever").durationMs);
    });
});
