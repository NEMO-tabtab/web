/*
 * 엑셀(.xlsx)·CSV 파일을 표(줄마다 칸 배열)로 읽는다. 칸의 값은 모두 글자이고, 빈 칸은 "" 이다.
 * 어떤 칸이 이름이고 주소인지는 여기서 정하지 않는다(scripts/shops/list-import.mjs).
 *
 * - 엑셀은 개발용 도구 read-excel-file 로 읽는다. 첫 시트가 기본이고 --sheet 로 고른다
 * - CSV 는 UTF-8(머리표 BOM 있어도 됨)을 먼저 읽고, 깨지면 한국 엑셀의 기본 저장 형식(EUC-KR/CP949)으로 읽는다
 * - 쉼표·탭·세미콜론·세로선으로 나뉜 파일을 첫 줄을 보고 알아낸다. 따옴표 안의 줄바꿈도 읽는다
 *
 * 테스트: src/lib/shops/readTable.test.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * 칸 하나를 글자로 바꾼다. 숫자는 쓴 그대로의 숫자 글자, 날짜는 YYYY-MM-DD 다.
 * 줄바꿈·연속 공백·보이지 않는 공백(NBSP, 전각 공백, 폭 없는 공백)은 공백 하나로 합치고 앞뒤를 자른다.
 * @param {unknown} value
 */
export function cleanCell(value) {
    if (value === null || value === undefined) return "";
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10);
    if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
    if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
    return String(value)
        .normalize("NFC")
        .replace(/[ 　​-‍﻿]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

/**
 * 글자 파일의 바이트를 글자로 바꾼다. UTF-16(엑셀의 "유니코드 텍스트")·UTF-8 을 먼저 보고, UTF-8 이 아니면 EUC-KR 로 읽는다.
 * @param {Uint8Array} bytes
 */
export function decodeText(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes).replace(/^﻿/, "");
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes).replace(/^﻿/, "");
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
    } catch {
        return new TextDecoder("euc-kr").decode(bytes);
    }
}

/** 첫 줄(따옴표 밖)에서 가장 많이 나오는 구분자. 동점이면 쉼표가 먼저다 */
export function detectDelimiter(text) {
    const line = text.split(/\r\n|\n|\r/).find((each) => each.trim() !== "") ?? "";
    const counts = new Map([",", "\t", ";", "|"].map((mark) => [mark, 0]));
    let quoted = false;
    for (const char of line) {
        if (char === '"') quoted = !quoted;
        else if (!quoted && counts.has(char)) counts.set(char, counts.get(char) + 1);
    }
    let best = ",";
    for (const [mark, count] of counts) if (count > counts.get(best)) best = mark;
    return best;
}

/**
 * 구분자로 나뉜 글자를 줄과 칸으로 나눈다. 큰따옴표로 감싼 칸 안의 구분자·줄바꿈·"" 를 읽는다.
 * @param {string} text
 * @param {string} delimiter
 * @returns {string[][]}
 */
export function parseDelimited(text, delimiter) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    const endCell = () => {
        row.push(cell);
        cell = "";
    };
    const endRow = () => {
        endCell();
        rows.push(row);
        row = [];
    };
    for (let at = 0; at < text.length; at += 1) {
        const char = text[at];
        if (quoted) {
            if (char !== '"') cell += char;
            else if (text[at + 1] === '"') {
                cell += '"';
                at += 1;
            } else quoted = false;
        } else if (char === '"' && cell === "") quoted = true;
        else if (char === delimiter) endCell();
        else if (char === "\n" || char === "\r") {
            if (char === "\r" && text[at + 1] === "\n") at += 1;
            endRow();
        } else cell += char;
    }
    if (cell !== "" || row.length > 0) endRow();
    return rows;
}

/** 뒤쪽의 빈 줄을 뺀다. 가운데 빈 줄은 줄 번호를 맞추려고 그대로 둔다 */
function trimEnd(rows) {
    let end = rows.length;
    while (end > 0 && rows[end - 1].every((cell) => cell === "")) end -= 1;
    return rows.slice(0, end);
}

/** @param {string | number | undefined} sheet 시트 이름이나 번호(1부터). 없으면 첫 시트 */
async function readXlsx(file, sheet) {
    let lib;
    try {
        lib = await import("read-excel-file/node");
    } catch {
        throw new Error("엑셀을 읽는 도구(read-excel-file)가 없습니다. pnpm install 을 먼저 해 주세요.");
    }
    const which =
        sheet === undefined || sheet === "" ? undefined : /^\d+$/.test(String(sheet)) ? Number(sheet) : String(sheet);
    try {
        const rows = which === undefined ? await lib.readSheet(file) : await lib.readSheet(file, which);
        return rows.map((row) => row.map(cleanCell));
    } catch (error) {
        if (error instanceof lib.SheetNotFoundError)
            throw new Error(`${path.basename(file)}: 시트를 찾을 수 없습니다(${sheet}).`);
        if (error instanceof lib.InvalidSpreadsheetError || error instanceof lib.InvalidInputError) {
            throw new Error(
                `${path.basename(file)}: 엑셀(.xlsx) 파일로 열 수 없습니다. 암호가 걸렸거나 .xls 를 이름만 바꾼 파일일 수 있습니다. 엑셀에서 '다른 이름으로 저장'으로 .xlsx 나 CSV 로 저장해 주세요.`,
            );
        }
        throw error;
    }
}

/**
 * 파일을 표로 읽는다.
 * @param {string} file .xlsx · .csv · .tsv · .txt
 * @param {{ sheet?: string | number }} [options] sheet: 엑셀의 시트 이름이나 번호(1부터)
 * @returns {Promise<string[][]>} 줄마다 칸 글자. 뒤쪽 빈 줄은 뺀다
 */
export async function readTable(file, options = {}) {
    const extension = path.extname(file).toLowerCase();
    if (extension === ".xlsx" || extension === ".xlsm") return trimEnd(await readXlsx(file, options.sheet));
    if (extension === ".xls") {
        throw new Error(
            `${path.basename(file)}: 옛 엑셀(.xls)은 읽지 못합니다. 엑셀에서 '다른 이름으로 저장'으로 .xlsx 나 CSV 로 저장해 주세요.`,
        );
    }
    if ([".csv", ".tsv", ".txt"].includes(extension)) {
        const text = decodeText(readFileSync(file));
        return trimEnd(parseDelimited(text, detectDelimiter(text)).map((row) => row.map(cleanCell)));
    }
    throw new Error(
        `${path.basename(file)}: 읽을 수 없는 파일 형식입니다(${extension || "확장자 없음"}). .xlsx 나 .csv 를 넘겨 주세요.`,
    );
}
