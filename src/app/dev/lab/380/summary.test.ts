import { describe, expect, it } from "vitest";

import type { BenchTag } from "./manifest";
import { averageByVariant, toMarkdown, type BenchRow } from "./summary";

const row = (overrides: Partial<BenchRow>): BenchRow => ({
    item: "a",
    category: "피규어",
    tags: [],
    variant: "지금 방식",
    iou: 0.8,
    boundaryF: 0.7,
    ms: 100,
    coverage: 0.3,
    ...overrides,
});

describe("averageByVariant", () => {
    it("방법마다 점수 있는 사진만 평균하고, 시간은 모든 사진으로 평균한다", () => {
        const rows = [
            row({ item: "a", iou: 0.8, boundaryF: 0.6, ms: 100 }),
            row({ item: "b", iou: 0.6, boundaryF: 0.4, ms: 300 }),
            row({ item: "c", iou: undefined, boundaryF: undefined, ms: 200 }), // 정답 모양이 없다
            row({ item: "a", variant: "확대", iou: 0.9, boundaryF: 0.8, ms: 500 }),
        ];
        const [now, zoom] = averageByVariant(rows);

        expect(now).toMatchObject({ variant: "지금 방식", count: 3, scored: 2, ms: 200 });
        expect(now.iou).toBeCloseTo(0.7);
        expect(now.boundaryF).toBeCloseTo(0.5);
        expect(zoom).toMatchObject({ variant: "확대", count: 1, scored: 1 });
    });

    it("실패한 것은 점수 평균에서 빼고 실패 수로 센다", () => {
        const [now] = averageByVariant([row({ iou: 0.9 }), row({ item: "b", iou: 0, failed: true })]);

        expect(now).toMatchObject({ count: 2, scored: 1, failed: 1 });
        expect(now.iou).toBeCloseTo(0.9);
    });

    it("점수 있는 사진이 하나도 없으면 점수는 null 이다", () => {
        const [now] = averageByVariant([row({ iou: undefined, boundaryF: undefined })]);
        expect(now.iou).toBeNull();
    });
});

describe("toMarkdown", () => {
    const rows = [
        row({ item: "a", category: "피규어", tags: ["glossy"] as BenchTag[] }),
        row({ item: "b", category: "키링", tags: ["thin-parts", "glossy"] as BenchTag[], iou: 0.5, boundaryF: 0.4 }),
    ];

    it("전체·종류별·어려운 점별 표를 만든다", () => {
        const text = toMarkdown(rows);

        expect(text).toContain("**전체**");
        expect(text).toContain("**종류: 피규어**");
        expect(text).toContain("**종류: 키링**");
        expect(text).toContain("**어려운 점: 반짝임(금속·광택)**");
        expect(text).toContain("**어려운 점: 가는 부분(고리·체인·끈)**");
        expect(text).not.toContain("어려운 점: 투명"); // 해당하는 사진이 없는 항목은 만들지 않는다
    });

    it("점수는 0~100 으로 적는다", () => {
        expect(toMarkdown([row({ iou: 0.8, boundaryF: 0.7 })])).toContain(
            "| 지금 방식 | 1 | 1 | 80.0 | 70.0 | 100ms | 0 |",
        );
    });

    it("사진 파일 이름이나 경로는 들어가지 않는다", () => {
        expect(toMarkdown(rows)).not.toMatch(/\.(jpe?g|png)/i);
    });
});
