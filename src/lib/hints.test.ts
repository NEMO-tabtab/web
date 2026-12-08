import { describe, expect, it } from "vitest";

import {
    DEFAULT_HINT_MODE,
    HINT_KINDS,
    HINT_MODES,
    HINT_MODE_ORDER,
    isHintVisible,
    parseHintMode,
    type HintKind,
} from "./hints";

const KINDS = Object.keys(HINT_KINDS) as HintKind[];

describe("설명 보이기 모드", () => {
    it("기본은 '전체'라서 모드를 바꾸지 않은 앱은 지금과 같다", () => {
        expect(DEFAULT_HINT_MODE).toBe("full");
        for (const kind of KINDS) expect(isHintVisible(kind, DEFAULT_HINT_MODE)).toBe(true);
    });

    it("'끄기'는 모든 종류의 설명을 숨긴다", () => {
        for (const kind of KINDS) expect(isHintVisible(kind, "off")).toBe(false);
    });

    it("'최소'는 조작·입력 방법만 남긴다", () => {
        expect(KINDS.filter((kind) => isHintVisible(kind, "minimal"))).toEqual(["how"]);
    });

    it("모드마다 제목과 설명이 있고, 보여 주는 순서에 빠짐이 없다", () => {
        expect([...HINT_MODE_ORDER].sort()).toEqual(Object.keys(HINT_MODES).sort());
        for (const mode of Object.values(HINT_MODES)) {
            expect(mode.title).not.toBe("");
            expect(mode.description).not.toBe("");
        }
    });

    it("보이는 종류로 적힌 것이 모두 알려진 종류다", () => {
        for (const mode of Object.values(HINT_MODES)) {
            for (const kind of mode.shown) expect(KINDS).toContain(kind);
        }
    });

    it("기기에 적힌 값이 이상하면 '전체'로 본다", () => {
        expect(parseHintMode("off")).toBe("off");
        expect(parseHintMode("minimal")).toBe("minimal");
        expect(parseHintMode("full")).toBe("full");
        for (const bad of [null, undefined, "", "OFF", "none", 0, {}, "toString", "constructor"]) {
            expect(parseHintMode(bad)).toBe("full");
        }
    });
});
