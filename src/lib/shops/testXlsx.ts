import { strToU8, zipSync } from "fflate";

/*
 * 테스트에서 쓸 엑셀(.xlsx) 파일을 코드로 만든다 — 엑셀이 저장하는 것과 같은 모양(공유 문자열)이다.
 * 가져오기 도구(scripts/shops/read-table.mjs)를 시험할 때만 쓰고, 앱에서는 부르지 않는다.
 */

const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const column = (at: number) => String.fromCharCode(65 + at);

/** 한 시트: 시트 이름과 줄마다 칸 값(글자·숫자·빈 칸) */
export type TestSheet = { name: string; rows: Array<Array<string | number | null>> };

/**
 * 시트들을 .xlsx 바이트로 만든다. 숫자는 숫자 칸으로, 글자는 공유 문자열 칸으로 저장한다.
 * @param sheets 첫 시트가 기본으로 읽히는 시트다
 */
export function makeXlsx(sheets: TestSheet[]): Uint8Array {
    const strings: string[] = [];
    const indexOf = (text: string) => {
        const found = strings.indexOf(text);
        if (found >= 0) return found;
        strings.push(text);
        return strings.length - 1;
    };

    const sheetXml = sheets.map(({ rows }) => {
        const body = rows
            .map((row, r) => {
                const cells = row
                    .map((value, c) => {
                        const ref = `${column(c)}${r + 1}`;
                        if (value === null || value === "") return "";
                        if (typeof value === "number") return `<c r="${ref}"><v>${value}</v></c>`;
                        return `<c r="${ref}" t="s"><v>${indexOf(value)}</v></c>`;
                    })
                    .join("");
                return `<row r="${r + 1}">${cells}</row>`;
            })
            .join("");
        return `${header}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
    });

    const files: Record<string, Uint8Array> = {
        "[Content_Types].xml": strToU8(
            `${header}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets
                .map(
                    (_, at) =>
                        `<Override PartName="/xl/worksheets/sheet${at + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
                )
                .join(
                    "",
                )}<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`,
        ),
        "_rels/.rels": strToU8(
            `${header}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
        ),
        "xl/workbook.xml": strToU8(
            `${header}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets
                .map((sheet, at) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${at + 1}" r:id="rId${at + 1}"/>`)
                .join("")}</sheets></workbook>`,
        ),
        "xl/_rels/workbook.xml.rels": strToU8(
            `${header}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
                .map(
                    (_, at) =>
                        `<Relationship Id="rId${at + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${at + 1}.xml"/>`,
                )
                .join(
                    "",
                )}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
        ),
        "xl/sharedStrings.xml": strToU8(
            `${header}<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${strings
                .map((text) => `<si><t xml:space="preserve">${escapeXml(text)}</t></si>`)
                .join("")}</sst>`,
        ),
    };
    sheetXml.forEach((xml, at) => {
        files[`xl/worksheets/sheet${at + 1}.xml`] = strToU8(xml);
    });
    return zipSync(files);
}
