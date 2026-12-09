import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
    cleanCell,
    decodeText,
    detectDelimiter,
    parseDelimited,
    readTable,
} from "../../../scripts/shops/read-table.mjs";
import { makeXlsx } from "./testXlsx";

/* 가게 이름·주소는 모두 지어낸 것이다 */

describe("칸 글자 다듬기", () => {
    it("숫자·날짜·참거짓·빈 칸을 글자로 바꾼다", () => {
        expect(cleanCell(37.5559091897285)).toBe("37.5559091897285");
        expect(cleanCell(2)).toBe("2");
        expect(cleanCell(new Date("2026-12-09T00:00:00Z"))).toBe("2026-12-09");
        expect(cleanCell(true)).toBe("TRUE");
        expect(cleanCell(null)).toBe("");
        expect(cleanCell(undefined)).toBe("");
        expect(cleanCell(Number.NaN)).toBe("");
    });

    it("앞뒤 공백, 연속 공백, 줄바꿈, 보이지 않는 공백(NBSP·전각 공백·폭 없는 공백)을 공백 하나로 합친다", () => {
        expect(cleanCell("  가게A 홍대점 ")).toBe("가게A 홍대점");
        expect(cleanCell("서울 마포구\n테스트로　1")).toBe("서울 마포구 테스트로 1");
        expect(cleanCell("가​게")).toBe("가 게");
    });
});

describe("글자 파일 읽기", () => {
    const utf8 = (text: string) => new TextEncoder().encode(text);

    it("UTF-8 을 읽고, 맨 앞의 BOM 은 뗀다", () => {
        expect(decodeText(utf8("가게A,서울"))).toBe("가게A,서울");
        expect(decodeText(utf8("﻿가게A,서울"))).toBe("가게A,서울");
    });

    it("UTF-8 이 아니면 한국 엑셀의 기본 저장 형식(EUC-KR/CP949)으로 읽는다", () => {
        const bytes = Uint8Array.from([176, 161, 176, 212, 65, 44, 188, 173, 191, 239, 10]);
        expect(decodeText(bytes)).toBe("가게A,서울\n");
    });

    it("UTF-16(엑셀의 '유니코드 텍스트')도 읽는다", () => {
        expect(decodeText(Buffer.from("﻿가게A\t서울", "utf16le"))).toBe("가게A\t서울");
    });
});

describe("구분자와 칸 나누기", () => {
    it("첫 줄에서 가장 많이 나온 구분자를 고른다 — 따옴표 안은 세지 않는다", () => {
        expect(detectDelimiter("가게명,주소,층\n가게A,서울,2")).toBe(",");
        expect(detectDelimiter("가게명\t주소\t층")).toBe("\t");
        expect(detectDelimiter("가게명;주소;층")).toBe(";");
        expect(detectDelimiter('"가게명,주소"\t층')).toBe("\t");
        expect(detectDelimiter("\n\n가게명|주소")).toBe("|");
        expect(detectDelimiter("가게명")).toBe(",");
    });

    it("따옴표 안의 구분자·줄바꿈·큰따옴표를 칸 안의 글자로 읽는다", () => {
        const text = '이름,주소\r\n"가게A, 본점","서울 마포구\n테스트로 1"\r\n"그는 ""가게"" 라고",\r\n';
        expect(parseDelimited(text, ",")).toEqual([
            ["이름", "주소"],
            ["가게A, 본점", "서울 마포구\n테스트로 1"],
            ['그는 "가게" 라고', ""],
        ]);
    });

    it("줄 끝이 \\n·\\r\\n·\\r 이어도 읽고, 마지막 줄에 줄바꿈이 없어도 읽는다", () => {
        expect(parseDelimited("a,b\nc,d\r\ne,f\rg,h", ",")).toEqual([
            ["a", "b"],
            ["c", "d"],
            ["e", "f"],
            ["g", "h"],
        ]);
    });

    it("빈 칸과 빈 줄을 남긴다 — 줄 번호가 엑셀과 같아야 하기 때문이다", () => {
        expect(parseDelimited("a,,c\n\nd,e,", ",")).toEqual([["a", "", "c"], [""], ["d", "e", ""]]);
    });
});

describe("파일 읽기", () => {
    let dir: string;
    beforeAll(() => {
        dir = mkdtempSync(path.join(tmpdir(), "shops-read-"));
    });
    afterAll(() => rmSync(dir, { recursive: true, force: true }));
    const at = (name: string) => path.join(dir, name);

    it("CSV: UTF-8·BOM·따옴표를 읽고 뒤쪽 빈 줄은 뺀다", async () => {
        writeFileSync(at("a.csv"), '﻿가게명,주소\n"가게A, 본점", 서울 마포구 테스트로 1 \n,\n\n');
        expect(await readTable(at("a.csv"))).toEqual([
            ["가게명", "주소"],
            ["가게A, 본점", "서울 마포구 테스트로 1"],
        ]);
    });

    it("CSV: 한국 엑셀이 저장한 EUC-KR 도 읽는다", async () => {
        writeFileSync(at("euckr.csv"), Uint8Array.from([176, 161, 176, 212, 65, 44, 188, 173, 191, 239, 10]));
        expect(await readTable(at("euckr.csv"))).toEqual([["가게A", "서울"]]);
    });

    it("TSV·텍스트 파일도 구분자를 알아본다", async () => {
        writeFileSync(at("a.tsv"), "가게명\t주소\n가게A\t서울");
        expect(await readTable(at("a.tsv"))).toEqual([
            ["가게명", "주소"],
            ["가게A", "서울"],
        ]);
    });

    it("엑셀: 첫 시트를 읽고, 숫자는 쓴 그대로의 글자로 바꾼다", async () => {
        writeFileSync(
            at("a.xlsx"),
            makeXlsx([
                {
                    name: "목록",
                    rows: [
                        ["가게명", "주소", "층", "위도", "경도"],
                        ["가게A", "서울 마포구 테스트로 1", 2, 37.5559091897285, 126.924886383694],
                        ["가게B", "부산 해운대구 시험로 1", "지하 1층", null, null],
                    ],
                },
                { name: "메모", rows: [["읽지 않는 시트"]] },
            ]),
        );
        expect(await readTable(at("a.xlsx"))).toEqual([
            ["가게명", "주소", "층", "위도", "경도"],
            ["가게A", "서울 마포구 테스트로 1", "2", "37.5559091897285", "126.924886383694"],
            ["가게B", "부산 해운대구 시험로 1", "지하 1층", "", ""],
        ]);
    });

    it("엑셀: --sheet 로 시트를 이름이나 번호(1부터)로 고른다", async () => {
        const file = at("two.xlsx");
        writeFileSync(
            file,
            makeXlsx([
                {
                    name: "첫째",
                    rows: [
                        ["가게명", "주소"],
                        ["가게A", "서울"],
                    ],
                },
                {
                    name: "둘째",
                    rows: [
                        ["가게명", "주소"],
                        ["가게B", "부산"],
                    ],
                },
            ]),
        );
        expect((await readTable(file, { sheet: "둘째" }))[1][0]).toBe("가게B");
        expect((await readTable(file, { sheet: 2 }))[1][0]).toBe("가게B");
        expect((await readTable(file, { sheet: "2" }))[1][0]).toBe("가게B");
        await expect(readTable(file, { sheet: "없는시트" })).rejects.toThrow("시트를 찾을 수 없습니다(없는시트)");
    });

    it("엑셀이 아닌 파일을 .xlsx 라고 하면 해결 방법을 알려 준다", async () => {
        writeFileSync(at("fake.xlsx"), "이건 엑셀이 아닙니다");
        await expect(readTable(at("fake.xlsx"))).rejects.toThrow(
            /fake\.xlsx: 엑셀\(\.xlsx\) 파일로 열 수 없습니다.*다른 이름으로 저장/,
        );
    });

    it("옛 엑셀(.xls)과 모르는 형식은 읽지 못한다고 알려 준다", async () => {
        writeFileSync(at("old.xls"), "x");
        await expect(readTable(at("old.xls"))).rejects.toThrow("옛 엑셀(.xls)은 읽지 못합니다");
        writeFileSync(at("a.pdf"), "x");
        await expect(readTable(at("a.pdf"))).rejects.toThrow("읽을 수 없는 파일 형식입니다(.pdf)");
    });
});
