import type { GoodsRecognition } from "@/lib/ai/goodsRecognition";
import { LAB_MODELS, LAB_PROMPTS, columnKey, type LabResult } from "@/lib/ai/labCompare";

/**
 * 답을 정답과 견준 판정. right = 정답이 답에 있음, candidate = 가장 알맞은 답은 아니지만 '혹시 이건가요?' 후보에 있음,
 * wrong = 이름을 댔는데 틀림, unsure = 이름을 대지 못함(모르겠대요, 종류만 알아봄).
 * 틀림이 모름보다 나쁘다 — 틀린 이름은 사용자가 모르고 저장할 수 있다.
 */
export type Mark = "right" | "candidate" | "wrong" | "unsure";

export interface Row {
    id: string;
    name: string;
    photo: Blob;
    /** waiting = 아직 안 보냄, sending = 보내는 중, done = 비교함, uncut = 오리지 못해 안 보냄, failed = 답을 못 받음 */
    status: "waiting" | "sending" | "done" | "uncut" | "failed";
    results: LabResult[];
    /** 정답 — 파일 이름에서 읽거나 사용자가 적은 것 */
    truth: string;
    /** 결과 한 칸(`columnKey`)마다의 판정. 자동으로 채우고 사용자가 고칠 수 있다 */
    marks: Partial<Record<string, Mark>>;
}

/** 비교하는 한 칸 — 모델 × 안내문 */
export interface Column {
    key: string;
    model: string;
    prompt: string;
    label: string;
}

const labelOf = (list: readonly { id: string; label: string }[], id: string) =>
    list.find((each) => each.id === id)?.label ?? id;

/** 고른 모델과 안내문의 모든 짝. 안내문이 바깥 차례다(같은 모델의 안내문끼리 나란히 보이게) */
export function columnsFor(models: readonly string[], prompts: readonly string[]): Column[] {
    return models.flatMap((model) =>
        prompts.map((prompt) => ({
            key: columnKey(model, prompt),
            model,
            prompt,
            label: `${labelOf(LAB_MODELS, model)} · ${labelOf(LAB_PROMPTS, prompt)}`,
        })),
    );
}

export interface ColumnSummary {
    key: string;
    label: string;
    right: number;
    candidate: number;
    wrong: number;
    unsure: number;
    /** 답을 받은 것의 평균 시간(ms). 하나도 없으면 null */
    avgMs: number | null;
}

const resultOf = (row: Row, column: Column) =>
    row.results.find((result) => result.model === column.model && result.prompt === column.prompt);

/** 칸마다 판정과 평균 시간을 센다. `rated` 는 판정을 하나라도 가진 사진 수 */
export function summarize(
    rows: readonly Row[],
    columns: readonly Column[],
): { rated: number; columns: ColumnSummary[] } {
    const done = rows.filter((row) => row.status === "done");
    const rated = done.filter((row) => Object.values(row.marks).some(Boolean)).length;
    return {
        rated,
        columns: columns.map((column): ColumnSummary => {
            const count = (mark: Mark) => done.filter((row) => row.marks[column.key] === mark).length;
            const times = done
                .map((row) => resultOf(row, column))
                .filter((result): result is LabResult => result !== undefined && result.answer !== null)
                .map((result) => result.ms);
            return {
                key: column.key,
                label: column.label,
                right: count("right"),
                candidate: count("candidate"),
                wrong: count("wrong"),
                unsure: count("unsure"),
                avgMs: times.length > 0 ? Math.round(times.reduce((sum, ms) => sum + ms, 0) / times.length) : null,
            };
        }),
    };
}

/**
 * 파일 이름에서 정답을 읽는다 — "미스터 두낫띵 - 요가.jpg" → "미스터 두낫띵 - 요가".
 * 카메라·메신저가 붙인 이름(IMG_1234, DSC01234, 숫자뿐)은 정답이 아니라서 빈 문자열이다. 괄호로 붙인 번호 "(2)"는 뗀다.
 */
export function truthFromFileName(fileName: string): string {
    const name = fileName
        .replace(/\.[^.]+$/, "")
        .replace(/_+/g, " ")
        .replace(/\s*[(（]\d{1,3}[)）]\s*$/, "")
        .replace(/\s+/g, " ")
        .trim();
    if (!name || /^[\d\s-]+$/.test(name)) return "";
    if (/^(img|dsc|dscn|pxl|photo|image|screenshot|스크린샷|사진)[\s-]*\d/i.test(name)) return "";
    return name;
}

/** 견줄 때 달라지기 쉬운 것(띄어쓰기·문장부호·전각·대소문자)을 없앤다 */
function norm(text: string): string {
    return text
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[\s·・\-_.,!?'"“”‘’()[\]【】「」『』:：;；/\\&]+/g, "");
}

/** 정답을 낱말로 가른다 — "작품 - 캐릭터 - 종류"처럼 ' - '·'·'·'/'·'|'·',' 로 나눈 것 */
const tokensOf = (truth: string) =>
    truth
        .split(/\s+[-–—]\s+|[|/,·・]/)
        .map(norm)
        .filter(Boolean);

/**
 * 정답과 답을 견준다. 정답의 모든 낱말이 답(작품·캐릭터·원문·종류·만든 곳)에 들어 있으면 맞음,
 * 이름을 대지 못했으면 모름, 후보까지 합쳐야 들어 있으면 후보에 있음, 아니면 틀림. 정답이 없거나 답이 없으면 판정하지 않는다.
 * 사용자가 눈으로 보고 고칠 수 있는 첫 판정일 뿐이다.
 */
export function autoMark(truth: string, answer: GoodsRecognition | null): Mark | undefined {
    const tokens = tokensOf(truth);
    if (tokens.length === 0 || !answer) return undefined;
    const names = [answer.title, answer.titleOriginal, answer.character, answer.characterOriginal].filter(Boolean);
    const said = norm([...names, answer.kind, answer.brand].filter(Boolean).join(" "));
    if (tokens.every((token) => said.includes(token))) return "right";
    if (names.length === 0) return "unsure";
    const others = norm(
        (answer.alternatives ?? [])
            .flatMap((each) => [each.title, each.character, each.brand])
            .filter(Boolean)
            .join(" "),
    );
    return tokens.every((token) => `${said}${others}`.includes(token)) ? "candidate" : "wrong";
}

/** 답을 한 줄로 — "스미스키 · 요가 · 피규어 · 드림즈 (확신 낮음, 후보: 미스터 두낫띵)" */
export function answerLine(answer: GoodsRecognition): string {
    const main = [
        answer.title ?? answer.titleOriginal,
        answer.character ?? answer.characterOriginal,
        answer.kind,
        answer.brand,
    ]
        .filter(Boolean)
        .join(" · ");
    const confidence =
        answer.confidence && `확신 ${{ high: "높음", medium: "중간", low: "낮음" }[answer.confidence] ?? "?"}`;
    const alternatives =
        answer.alternatives?.length &&
        `후보: ${answer.alternatives.map((each) => [each.title, each.character].filter(Boolean).join(" ")).join(", ")}`;
    const notes = [confidence, alternatives].filter(Boolean).join(", ");
    return `${main || "모르겠대요"}${notes ? ` (${notes})` : ""}`;
}

const MARK_TEXT: Record<Mark, string> = { right: "맞음", candidate: "후보에 있음", wrong: "틀림", unsure: "모름" };

export { MARK_TEXT };

/** 표의 칸에 넣을 수 있게 `|` 와 줄바꿈을 없앤다 */
const cell = (text: string) =>
    text
        .replace(/[|\r\n]+/g, " ")
        .replace(/\s+/g, " ")
        .trim() || "-";

function answerText(result: LabResult | undefined): string {
    if (!result || result.answer === null) return `못 받음(${result?.error ?? "-"})`;
    return answerLine(result.answer);
}

/** 이슈에 붙일 표. 정답이 곧 파일 이름이라 정답 칸을 쓰고 사진 순번을 앞에 붙인다 */
export function toMarkdown(rows: readonly Row[], columns: readonly Column[]): string {
    const done = rows.filter((row) => row.status === "done");
    const head = ["사진", "정답", ...columns.flatMap((column) => [`${column.label} 답`, `${column.label} 판정`])];
    const lines = [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`];
    done.forEach((row, index) => {
        const cells = [
            String(index + 1),
            cell(row.truth),
            ...columns.flatMap((column) => {
                const mark = row.marks[column.key];
                return [cell(answerText(resultOf(row, column))), mark ? MARK_TEXT[mark] : "-"];
            }),
        ];
        lines.push(`| ${cells.join(" | ")} |`);
    });
    const { columns: summary } = summarize(rows, columns);
    lines.push(
        "",
        ...summary.map(
            (m) =>
                `- ${m.label}: 맞음 ${m.right} · 후보에 있음 ${m.candidate} · 틀림 ${m.wrong} · 모름 ${m.unsure}${m.avgMs === null ? "" : ` · 평균 ${m.avgMs}ms`}`,
        ),
    );
    return lines.join("\n");
}
