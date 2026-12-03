import { describe, expect, it } from "vitest";

import { LAB_MODELS, type LabResult } from "@/lib/ai/labCompare";

import { summarize, toMarkdown, type Row } from "./results";

const [LITE, HIGH] = LAB_MODELS.map((model) => model.id);

const result = (model: string, ms: number, answer: LabResult["answer"], error?: string): LabResult => ({
    model,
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

describe("판정 세기", () => {
    it("모델마다 맞음·틀림·모름과 평균 시간을 센다", () => {
        const rows = [
            row({
                id: "a",
                results: [result(LITE, 1000, {}), result(HIGH, 3000, { title: "치이카와" })],
                marks: { [LITE]: "wrong", [HIGH]: "right" },
            }),
            row({
                id: "b",
                results: [result(LITE, 2000, { title: "x" }), result(HIGH, 0, null, "quota")],
                marks: { [LITE]: "right", [HIGH]: "unsure" },
            }),
            // 아직 보내지 않은 사진은 세지 않는다
            row({ id: "c", status: "waiting", marks: { [LITE]: "right" } }),
        ];

        const { rated, models } = summarize(rows);

        expect(rated).toBe(2);
        expect(models.find((m) => m.model === LITE)).toMatchObject({ right: 1, wrong: 1, unsure: 0, avgMs: 1500 });
        // 답을 못 받은 시간은 평균에 넣지 않는다
        expect(models.find((m) => m.model === HIGH)).toMatchObject({ right: 1, wrong: 0, unsure: 1, avgMs: 3000 });
    });

    it("비교한 사진이 없으면 평균은 null 이다", () => {
        expect(summarize([]).models.every((model) => model.avgMs === null)).toBe(true);
    });
});

describe("이슈에 붙일 표", () => {
    it("사진 이름 대신 순번을 쓰고, 표를 깨는 글자를 없앤다", () => {
        const text = toMarkdown([
            row({
                truth: "치이카와 | 하치와레\n인형",
                results: [result(LITE, 1000, {}), result(HIGH, 2000, { title: "치이카와", character: "하치와레" })],
                marks: { [HIGH]: "right" },
            }),
        ]);

        expect(text).not.toContain("IMG_0001");
        const body = text.split("\n")[2];
        expect(body.startsWith("| 1 | 치이카와 하치와레 인형 |")).toBe(true);
        expect(body).toContain("모르겠대요 | - ");
        expect(body).toContain("치이카와 · 하치와레 | 맞음 |");
        expect(text).toContain("- 높은 모델: 맞음 1");
    });
});
