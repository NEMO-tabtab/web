import { LAB_MODELS, type LabResult } from "@/lib/ai/labCompare";

/** 사용자가 답을 보고 표시하는 판정 */
export type Mark = "right" | "wrong" | "unsure";

export interface Row {
    id: string;
    name: string;
    photo: Blob;
    /** waiting = 아직 안 보냄, sending = 보내는 중, done = 비교함, uncut = 오리지 못해 안 보냄, failed = 답을 못 받음 */
    status: "waiting" | "sending" | "done" | "uncut" | "failed";
    results: LabResult[];
    /** 사용자가 적은 정답 */
    truth: string;
    marks: Partial<Record<string, Mark>>;
}

export interface ModelSummary {
    model: string;
    label: string;
    right: number;
    wrong: number;
    unsure: number;
    /** 답을 받은 것의 평균 시간(ms). 하나도 없으면 null */
    avgMs: number | null;
}

/** 모델마다 판정과 평균 시간을 센다. `rated` 는 판정을 하나라도 표시한 사진 수 */
export function summarize(rows: readonly Row[]): { rated: number; models: ModelSummary[] } {
    const done = rows.filter((row) => row.status === "done");
    const rated = done.filter((row) => Object.values(row.marks).some(Boolean)).length;
    const models = LAB_MODELS.map(({ id, label }): ModelSummary => {
        const count = (mark: Mark) => done.filter((row) => row.marks[id] === mark).length;
        const times = done
            .map((row) => row.results.find((result) => result.model === id))
            .filter((result): result is LabResult => result !== undefined && result.answer !== null)
            .map((result) => result.ms);
        return {
            model: id,
            label,
            right: count("right"),
            wrong: count("wrong"),
            unsure: count("unsure"),
            avgMs: times.length > 0 ? Math.round(times.reduce((sum, ms) => sum + ms, 0) / times.length) : null,
        };
    });
    return { rated, models };
}

const MARK_TEXT: Record<Mark, string> = { right: "맞음", wrong: "틀림", unsure: "모름" };

/** 표의 칸에 넣을 수 있게 `|` 와 줄바꿈을 없앤다 */
const cell = (text: string) => text.replace(/[|\r\n]+/g, " ").replace(/\s+/g, " ").trim() || "-";

function answerText(result: LabResult | undefined): string {
    if (!result || result.answer === null) return `못 받음(${result?.error ?? "-"})`;
    const { title, character, kind, brand } = result.answer;
    return [title, character, kind, brand].filter(Boolean).join(" · ") || "모르겠대요";
}

/** 이슈에 붙일 표. 사진 이름 대신 순번을 쓴다 — 파일 이름에 개인 정보가 들어 있을 수 있다 */
export function toMarkdown(rows: readonly Row[]): string {
    const done = rows.filter((row) => row.status === "done");
    const head = ["사진", "정답", ...LAB_MODELS.flatMap((model) => [`${model.label} 답`, `${model.label} 판정`])];
    const lines = [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`];
    done.forEach((row, index) => {
        const cells = [
            String(index + 1),
            cell(row.truth),
            ...LAB_MODELS.flatMap((model) => {
                const mark = row.marks[model.id];
                return [
                    cell(answerText(row.results.find((result) => result.model === model.id))),
                    mark ? MARK_TEXT[mark] : "-",
                ];
            }),
        ];
        lines.push(`| ${cells.join(" | ")} |`);
    });
    const { models } = summarize(rows);
    lines.push(
        "",
        ...models.map(
            (m) =>
                `- ${m.label}: 맞음 ${m.right} · 틀림 ${m.wrong} · 모름 ${m.unsure}${m.avgMs === null ? "" : ` · 평균 ${m.avgMs}ms`}`,
        ),
    );
    return lines.join("\n");
}
