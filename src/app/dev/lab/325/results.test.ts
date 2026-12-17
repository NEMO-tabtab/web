import { describe, expect, it } from "vitest";

import { LAB_MODELS, columnKey, type LabResult } from "@/lib/ai/labCompare";

import { answerLine, autoMark, columnsFor, summarize, toMarkdown, truthFromFileName, type Row } from "./results";

const [LITE, HIGH] = LAB_MODELS.map((model) => model.id);

const result = (model: string, ms: number, answer: LabResult["answer"], error?: string, prompt = "v2"): LabResult => ({
    model,
    prompt,
    ms,
    answer,
    ...(error && { error }),
});

const row = (overrides: Partial<Row>): Row => ({
    id: "1",
    name: "IMG_0001.jpg",
    photo: new Blob(["x"]),
    status: "done",
    results: [],
    truth: "",
    marks: {},
    ...overrides,
});

const MODEL_COLUMNS = columnsFor([LITE, HIGH], ["v2"]);

describe("비교하는 칸", () => {
    it("고른 모델과 안내문의 모든 짝이고, 같은 모델의 안내문끼리 이어진다", () => {
        const columns = columnsFor([LITE, HIGH], ["v1", "v2"]);

        expect(columns.map((column) => column.key)).toEqual([
            columnKey(LITE, "v1"),
            columnKey(LITE, "v2"),
            columnKey(HIGH, "v1"),
            columnKey(HIGH, "v2"),
        ]);
        expect(columns[0].label).toBe("가벼운 모델 · 이전 안내문");
        expect(columnsFor([], ["v1"])).toEqual([]);
    });
});

describe("판정 세기", () => {
    it("칸마다 맞음·후보에 있음·틀림·모름과 평균 시간을 센다", () => {
        const rows = [
            row({
                id: "a",
                results: [result(LITE, 1000, {}), result(HIGH, 3000, { title: "치이카와" })],
                marks: { [columnKey(LITE, "v2")]: "wrong", [columnKey(HIGH, "v2")]: "right" },
            }),
            row({
                id: "b",
                results: [result(LITE, 2000, { title: "x" }), result(HIGH, 0, null, "quota")],
                marks: { [columnKey(LITE, "v2")]: "candidate", [columnKey(HIGH, "v2")]: "unsure" },
            }),
            // 아직 보내지 않은 사진은 세지 않는다
            row({ id: "c", status: "waiting", marks: { [columnKey(LITE, "v2")]: "right" } }),
        ];

        const { rated, columns } = summarize(rows, MODEL_COLUMNS);

        expect(rated).toBe(2);
        expect(columns.find((c) => c.key === columnKey(LITE, "v2"))).toMatchObject({
            right: 0,
            candidate: 1,
            wrong: 1,
            unsure: 0,
            avgMs: 1500,
        });
        // 답을 못 받은 시간은 평균에 넣지 않는다
        expect(columns.find((c) => c.key === columnKey(HIGH, "v2"))).toMatchObject({
            right: 1,
            wrong: 0,
            unsure: 1,
            avgMs: 3000,
        });
    });

    it("같은 모델의 두 안내문을 따로 센다", () => {
        const columns = columnsFor([LITE], ["v1", "v2"]);
        const rows = [
            row({
                results: [
                    result(LITE, 1000, {}, undefined, "v1"),
                    result(LITE, 2000, { title: "치이카와" }, undefined, "v2"),
                ],
                marks: { [columnKey(LITE, "v1")]: "unsure", [columnKey(LITE, "v2")]: "right" },
            }),
        ];

        const { columns: counted } = summarize(rows, columns);

        expect(counted.map((c) => [c.right, c.unsure, c.avgMs])).toEqual([
            [0, 1, 1000],
            [1, 0, 2000],
        ]);
    });

    it("비교한 사진이 없으면 평균은 null 이다", () => {
        expect(summarize([], MODEL_COLUMNS).columns.every((column) => column.avgMs === null)).toBe(true);
    });
});

describe("파일 이름에서 정답 읽기", () => {
    it("확장자를 떼고, 밑줄은 띄어쓰기로, 괄호 번호는 뗀다", () => {
        expect(truthFromFileName("미스터 두낫띵 - 요가.jpg")).toBe("미스터 두낫띵 - 요가");
        expect(truthFromFileName("스미스키_욕실.PNG")).toBe("스미스키 욕실");
        expect(truthFromFileName("치이카와 하치와레 (2).jpeg")).toBe("치이카와 하치와레");
        expect(truthFromFileName("라이언.heic")).toBe("라이언");
    });

    it("카메라·메신저가 붙인 이름과 숫자뿐인 이름은 정답이 아니다", () => {
        for (const name of [
            "IMG_1234.jpg",
            "DSC01234.JPG",
            "PXL_20261215_093000.jpg",
            "20261215.jpg",
            "스크린샷 2026-12-15.png",
            "사진 12.jpg",
            "",
        ]) {
            expect(truthFromFileName(name)).toBe("");
        }
    });
});

describe("정답과 답 견주기", () => {
    it("정답의 모든 낱말이 작품·캐릭터·종류·만든 곳에 들어 있으면 맞음 — 띄어쓰기·대소문자·문장부호는 무시한다", () => {
        expect(autoMark("미스터 두낫띵", { title: "미스터 두낫띵", kind: "피규어" })).toBe("right");
        expect(autoMark("치이카와 - 하치와레", { title: "치이카와", character: "하치와레" })).toBe("right");
        expect(autoMark("hello kitty", { title: "Hello-Kitty" })).toBe("right");
        expect(autoMark("스미스키 - 피규어", { title: "스미스키", kind: "피규어" })).toBe("right");
    });

    it("원문이 정답이어도 맞음이다", () => {
        expect(autoMark("ちいかわ", { titleOriginal: "ちいかわ", kind: "인형" })).toBe("right");
    });

    it("이름을 대지 못했으면 모름이다 — 종류만 알아봤어도", () => {
        expect(autoMark("미스터 두낫띵", {})).toBe("unsure");
        expect(autoMark("미스터 두낫띵 - 피규어", { kind: "인형" })).toBe("unsure");
    });

    it("이름은 댔는데 정답이 아니면 틀림이다", () => {
        expect(autoMark("미스터 두낫띵", { title: "스미스키", kind: "피규어" })).toBe("wrong");
    });

    it("가장 알맞은 답은 아니지만 후보에 정답이 있으면 후보에 있음이다", () => {
        const answer = { title: "스미스키", alternatives: [{ title: "미스터 두낫띵" }] };

        expect(autoMark("미스터 두낫띵", answer)).toBe("candidate");
        expect(autoMark("라부부", answer)).toBe("wrong");
    });

    it("정답이 없거나 답을 받지 못했으면 판정하지 않는다", () => {
        expect(autoMark("", { title: "스미스키" })).toBeUndefined();
        expect(autoMark("  ", { title: "스미스키" })).toBeUndefined();
        expect(autoMark("스미스키", null)).toBeUndefined();
    });
});

describe("답을 한 줄로", () => {
    it("이름·종류·만든 곳에 확신 정도와 후보를 괄호로 덧붙인다", () => {
        expect(
            answerLine({
                title: "스미스키",
                character: "요가",
                kind: "피규어",
                brand: "드림즈",
                confidence: "low",
                alternatives: [{ title: "미스터 두낫띵" }, { title: "치이카와", character: "우사기" }],
            }),
        ).toBe("스미스키 · 요가 · 피규어 · 드림즈 (확신 낮음, 후보: 미스터 두낫띵, 치이카와 우사기)");
    });

    it("한국어로 옮기지 못한 이름은 원문으로, 아무것도 없으면 모르겠대요", () => {
        expect(answerLine({ titleOriginal: "ちいかわ", kind: "인형" })).toBe("ちいかわ · 인형");
        expect(answerLine({})).toBe("모르겠대요");
    });
});

describe("이슈에 붙일 표", () => {
    it("사진 이름 대신 순번을 쓰고, 표를 깨는 글자를 없앤다", () => {
        const text = toMarkdown(
            [
                row({
                    truth: "치이카와 | 하치와레\n인형",
                    results: [result(LITE, 1000, {}), result(HIGH, 2000, { title: "치이카와", character: "하치와레" })],
                    marks: { [columnKey(HIGH, "v2")]: "right" },
                }),
            ],
            MODEL_COLUMNS,
        );

        expect(text).not.toContain("IMG_0001");
        const body = text.split("\n")[2];
        expect(body.startsWith("| 1 | 치이카와 하치와레 인형 |")).toBe(true);
        expect(body).toContain("모르겠대요 | - ");
        expect(body).toContain("치이카와 · 하치와레 | 맞음 |");
        expect(text).toContain("- 높은 모델 · 수정한 안내문: 맞음 1");
    });

    it("안내문 칸이 늘면 열도 는다", () => {
        const columns = columnsFor([LITE], ["v1", "v2"]);

        const text = toMarkdown(
            [row({ truth: "x", results: [result(LITE, 1, {}, undefined, "v1"), result(LITE, 2, { title: "x" })] })],
            columns,
        );

        expect(text.split("\n")[0]).toBe(
            "| 사진 | 정답 | 가벼운 모델 · 이전 안내문 답 | 가벼운 모델 · 이전 안내문 판정 | 가벼운 모델 · 수정한 안내문 답 | 가벼운 모델 · 수정한 안내문 판정 |",
        );
    });
});
