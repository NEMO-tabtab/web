import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
    PLAIN_DESCRIPTION_GAP,
    UNDERLINED_DESCRIPTION_GAP,
    UNDERLINE_BAND_PX,
    descriptionGap,
    sectionHasUnderline,
} from "./headingUnderline";

/*
 * 제목 밑줄 규칙(디자인 규칙 U9, #441) — 페이지 제목과 구역 제목에는 밑줄이 붙고,
 * 밑줄이 제목 아래 7px 를 차지하므로 바로 아래 설명은 그만큼 더 띄운다.
 * (이 저장소의 시험은 JSX 를 읽지 못해 부품을 그려 보지 못한다. 부품이 쓰는 규칙을 시험한다.)
 */
describe("구역 제목의 밑줄", () => {
    it("구역 제목(h2)에는 따로 정하지 않아도 밑줄이 붙는다", () => {
        expect(sectionHasUnderline("h2")).toBe(true);
    });

    it("작은 제목(h3·h4)에는 따로 정하지 않으면 붙지 않는다", () => {
        expect(sectionHasUnderline("h3")).toBe(false);
        expect(sectionHasUnderline("h4")).toBe(false);
    });

    it("underline 을 주면 그 값이 우선한다 — h2 에서 빼고, h3 에 붙일 수 있다", () => {
        expect(sectionHasUnderline("h2", false)).toBe(false);
        expect(sectionHasUnderline("h3", true)).toBe(true);
    });
});

describe("밑줄 아래 설명의 간격", () => {
    it("밑줄이 있으면 14px, 없으면 4px 띄운다", () => {
        expect(descriptionGap(true)).toBe(UNDERLINED_DESCRIPTION_GAP);
        expect(descriptionGap(false)).toBe(PLAIN_DESCRIPTION_GAP);
        expect(UNDERLINED_DESCRIPTION_GAP).toBe("mt-3.5");
        expect(PLAIN_DESCRIPTION_GAP).toBe("mt-1");
    });

    it("밑줄 높이(7px)는 globals.css 의 .scribble 과 같고, 설명 간격(14px)이 그보다 크다", () => {
        const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
        const block = /\.scribble::after\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
        expect(block).toContain(`bottom: -${UNDERLINE_BAND_PX}px`);
        expect(block).toContain(`height: ${UNDERLINE_BAND_PX}px`);
        // mt-3.5 = 0.875rem = 14px
        expect(14).toBeGreaterThan(UNDERLINE_BAND_PX);
    });
});

describe("규칙 점검", () => {
    /** src 아래의 .ts·.tsx 파일 */
    const sources = (dir: string): string[] =>
        readdirSync(dir).flatMap((name) => {
            const path = join(dir, name);
            if (name.startsWith("._")) return [];
            if (statSync(path).isDirectory()) return sources(path);
            return /\.tsx?$/.test(name) ? [path] : [];
        });

    it("화면은 구역 제목의 밑줄을 titleClassName 으로 따로 넘기지 않는다 — Section 이 알아서 붙인다", () => {
        const offenders = sources(join(process.cwd(), "src")).filter(
            (file) =>
                !file.endsWith("headingUnderline.test.ts") &&
                /titleClassName=["{]+\s*["']?scribble/.test(readFileSync(file, "utf8")),
        );
        expect(offenders).toEqual([]);
    });
});
