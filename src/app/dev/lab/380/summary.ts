import { BENCH_TAGS, type BenchTag } from "./manifest";

/*
 * 시험 결과를 방법별·종류별로 모은다(#380). 사진 없이 숫자만 다루므로 이슈에 그대로 붙일 수 있다.
 */

export interface BenchRow {
    /** 시험 사진의 id */
    item: string;
    category: string;
    tags: readonly BenchTag[];
    /** 방법의 이름 */
    variant: string;
    /** 정답 모양이 없으면 없다 */
    iou?: number;
    boundaryF?: number;
    ms: number;
    /** 물건으로 본 비율(0~1) */
    coverage: number;
    /** 쓸 만한 모양이 나오지 않았다(너무 작거나 너무 큼) */
    failed?: boolean;
}

export interface Averages {
    variant: string;
    /** 이 평균에 든 사진 수 */
    count: number;
    /** 점수가 있는 사진 수 */
    scored: number;
    iou: number | null;
    boundaryF: number | null;
    ms: number;
    failed: number;
}

const mean = (values: number[]) =>
    values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

/** 방법별 평균. `rows` 를 먼저 거르면(종류·어려운 점) 그 안에서의 평균이 된다 */
export function averageByVariant(rows: readonly BenchRow[]): Averages[] {
    const names = [...new Set(rows.map((row) => row.variant))];
    return names.map((variant) => {
        const own = rows.filter((row) => row.variant === variant);
        const scored = own.filter((row) => row.iou !== undefined && !row.failed);
        return {
            variant,
            count: own.length,
            scored: scored.length,
            iou: mean(scored.map((row) => row.iou!)),
            boundaryF: mean(scored.map((row) => row.boundaryF!)),
            ms: mean(own.map((row) => row.ms)) ?? 0,
            failed: own.filter((row) => row.failed).length,
        };
    });
}

const percent = (value: number | null) => (value === null ? "—" : `${(value * 100).toFixed(1)}`);

function table(title: string, rows: readonly BenchRow[]): string {
    const lines = [
        `**${title}**`,
        "",
        "| 방법 | 사진 | 점수 있는 사진 | IoU | 가장자리 F | 걸린 시간 | 실패 |",
        "|---|---|---|---|---|---|---|",
    ];
    for (const row of averageByVariant(rows)) {
        lines.push(
            `| ${row.variant} | ${row.count} | ${row.scored} | ${percent(row.iou)} | ${percent(row.boundaryF)} | ${Math.round(row.ms)}ms | ${row.failed} |`,
        );
    }
    return lines.join("\n");
}

/**
 * 이슈에 붙일 표. 사진은 들어가지 않는다 — 사진 id 와 종류, 어려운 점, 숫자만 있다.
 * 전체 표 아래에 종류별·어려운 점별 표를 더한다. 점수는 0~100(클수록 좋다).
 */
export function toMarkdown(rows: readonly BenchRow[]): string {
    const parts = [table("전체", rows)];

    const categories = [...new Set(rows.map((row) => row.category))];
    for (const category of categories)
        parts.push(
            table(
                `종류: ${category}`,
                rows.filter((row) => row.category === category),
            ),
        );

    for (const tag of Object.keys(BENCH_TAGS) as BenchTag[]) {
        const tagged = rows.filter((row) => row.tags.includes(tag));
        if (tagged.length) parts.push(table(`어려운 점: ${BENCH_TAGS[tag]}`, tagged));
    }
    return parts.join("\n\n");
}
