import { describe, expect, it } from "vitest";

import { AUTO_DROP_DELAY, AUTO_TURN_MS, DROP_MS, HAND_DROP_DELAY } from "@/lib/handleTurn/beats";

import { LAB_CSS } from "./styles";

/** `@keyframes 이름 { … }` 마다 안쪽 글 */
function keyframeBodies(css: string): { name: string; body: string }[] {
    const found: { name: string; body: string }[] = [];
    let from = 0;
    for (;;) {
        const start = css.indexOf("@keyframes", from);
        if (start < 0) return found;
        const open = css.indexOf("{", start);
        const name = css.slice(start + "@keyframes".length, open).trim();
        let depth = 0;
        let end = open;
        for (; end < css.length; end++) {
            if (css[end] === "{") depth++;
            if (css[end] === "}" && --depth === 0) break;
        }
        found.push({ name, body: css.slice(open + 1, end) });
        from = end + 1;
    }
}

describe("시험 화면의 움직임", () => {
    it("캡슐과 손잡이는 앱의 움직임(gacha-*)을 같은 박자로 쓴다", () => {
        expect(LAB_CSS).toContain(`gacha-drop ${DROP_MS}ms linear ${HAND_DROP_DELAY}ms both`);
        expect(LAB_CSS).toContain(`gacha-drop ${DROP_MS}ms linear ${AUTO_DROP_DELAY}ms both`);
        expect(LAB_CSS).toContain(`gacha-turn ${AUTO_TURN_MS}ms`);
        expect(LAB_CSS).toContain(`gacha-shake ${AUTO_TURN_MS}ms`);
    });

    it("움직임을 줄이는 설정에서는 모든 움직임에 정지 모습이 있다", () => {
        for (const selector of [".lab505-capsule", ".lab505-word", ".lab505-coin", ".lab505-hint", ".lab505-pop"]) {
            expect(LAB_CSS, selector).toMatch(
                new RegExp(`\\[data-reduced="yes"\\][^{]*${selector.replace(".", "\\.")}`),
            );
        }
    });

    it("움직이는 것은 transform·opacity 와 점선 흐름(stroke-dashoffset)뿐이다(레이아웃을 흔들지 않는다)", () => {
        const all = keyframeBodies(LAB_CSS);
        // 시험 화면이 새로 만든 움직임 다섯 가지: 소리말 둘, 크레딧, 점선, 결과 카드
        expect(all.map((each) => each.name).sort()).toEqual([
            "lab505-coin",
            "lab505-march",
            "lab505-pop",
            "lab505-word",
            "lab505-word-still",
        ]);
        for (const { name, body } of all) {
            const properties = [...body.matchAll(/([a-z-]+)\s*:/g)].map((match) => match[1]);
            expect(properties.length, name).toBeGreaterThan(0);
            for (const property of properties) {
                expect(
                    ["transform", "opacity", "animation-timing-function", "stroke-dashoffset"],
                    `${name}: ${property}`,
                ).toContain(property);
            }
        }
    });
});
