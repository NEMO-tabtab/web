import { describe, expect, it } from "vitest";

import { CUTOUT_MODES, hasShape, initialMode, methodOf, replacesHandMade, type CutoutMode } from "./choose";
import { createMask } from "./mask";

describe("누끼를 고르는 방법 (#386)", () => {
    it("자동·눌러서·그려서 세 가지가 있고 이름과 안내가 있다", () => {
        expect(CUTOUT_MODES.map((mode) => mode.value)).toEqual(["auto", "tap", "draw"]);
        for (const mode of CUTOUT_MODES) {
            expect(mode.label).not.toBe("");
            expect(mode.hint).not.toBe("");
        }
        expect(new Set(CUTOUT_MODES.map((mode) => mode.label)).size).toBe(CUTOUT_MODES.length);
    });
});

describe("methodOf", () => {
    it("자동만 auto 로 남기고, 눌러서·그려서는 사용자가 직접 한 것이라 hand 로 남긴다", () => {
        expect(methodOf("auto")).toBe("auto");
        expect(methodOf("tap")).toBe("hand");
        expect(methodOf("draw")).toBe("hand");
    });
});

describe("initialMode", () => {
    it("이미 오린 모양이 있으면 전처럼 그려서, 처음 오리면 자동으로 연다", () => {
        expect(initialMode(true)).toBe("draw");
        expect(initialMode(false)).toBe("auto");
    });
});

describe("replacesHandMade", () => {
    it("손으로 고친 모양을 자동 결과로 저장할 때만 true — 그때 저장하기 전에 한 번 묻는다", () => {
        expect(replacesHandMade({ method: "hand" }, "auto")).toBe(true);
    });

    it("자동으로 오린 모양을 자동 결과로 바꾸거나, 손으로 고친 것을 손으로 다시 고치는 것은 묻지 않는다", () => {
        expect(replacesHandMade({ method: "auto" }, "auto")).toBe(false);
        for (const mode of ["tap", "draw"] as CutoutMode[]) {
            expect(replacesHandMade({ method: "hand" }, mode)).toBe(false);
            expect(replacesHandMade({ method: "auto" }, mode)).toBe(false);
        }
    });

    it("저장된 모양이 없으면 덮어쓸 것이 없다", () => {
        expect(replacesHandMade(null, "auto")).toBe(false);
        expect(replacesHandMade(undefined, "auto")).toBe(false);
    });
});

describe("hasShape", () => {
    it("물건이 조금이라도 있는 모양만 저장할 수 있다", () => {
        const empty = createMask(4, 4);
        const some = createMask(4, 4);
        some.data[5] = 1;

        expect(hasShape(empty)).toBe(false);
        expect(hasShape(some)).toBe(true);
        expect(hasShape(null)).toBe(false);
        expect(hasShape(undefined)).toBe(false);
    });

    it("반 이상 짙지 않은 흐린 값만 있으면 물건으로 치지 않는다", () => {
        const faint = createMask(4, 4, 0.2);

        expect(hasShape(faint)).toBe(false);
    });
});
