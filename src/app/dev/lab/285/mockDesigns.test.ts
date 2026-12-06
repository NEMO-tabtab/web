import { describe, expect, it } from "vitest";

import { CAPSULE_EXPRESSION_IDS } from "@/lib/nemo/capsule";
import { EXPRESSION_IDS } from "@/lib/nemo/expressions";

import { MOCK_DESIGNS, hashSeed, mockDesign } from "./mockDesigns";

describe("캐릭터 시안(#285)", () => {
    it("모든 시안이 실제 있는 표정이다", () => {
        for (const design of MOCK_DESIGNS) {
            const ids: readonly string[] = design.kind === "nemo" ? EXPRESSION_IDS : CAPSULE_EXPRESSION_IDS;
            expect(ids, `${design.kind}/${design.expression}`).toContain(design.expression);
        }
    });

    it("시안은 서로 겹치지 않는다", () => {
        const keys = MOCK_DESIGNS.map((design) => `${design.kind}/${design.expression}`);
        expect(new Set(keys).size).toBe(keys.length);
    });

    it("같은 종류는 늘 같은 시안이다", () => {
        expect(mockDesign("chiikawa-1")).toEqual(mockDesign("chiikawa-1"));
        expect(hashSeed("a")).toBe(hashSeed("a"));
    });

    it("종류가 많으면 여러 시안이 골고루 쓰인다", () => {
        const used = new Set(
            Array.from({ length: 200 }, (_, i) => {
                const design = mockDesign(`series-${i}`);
                return `${design.kind}/${design.expression}`;
            }),
        );
        expect(used.size).toBe(MOCK_DESIGNS.length);
    });
});
