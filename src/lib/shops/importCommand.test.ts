import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { parseImportArgs, runImport, runResolve, skippedToCsv } from "../../../scripts/shops/import-command.mjs";
import { shopListSchema } from "./schema";
import { makeXlsx } from "./testXlsx";

/* 가게 이름·주소·전화번호는 모두 지어낸 것이다. 파일은 임시 폴더에만 쓰고, 저장소의 candidates.json 은 건드리지 않는다 */

const HEADER = ["가게명", "지점명", "주소", "층", "위도", "경도", "전화번호"];

describe("import 인자 읽기", () => {
    it("파일과 옵션을 나눈다 — `--옵션 값` 과 `--옵션=값` 둘 다", () => {
        const options = parseImportArgs([
            "a.xlsx",
            "--sheet",
            "둘째",
            "b.csv",
            "--header-row=3",
            "--skipped",
            "out.csv",
            "--dry-run",
        ]);
        expect(options).toMatchObject({
            files: ["a.xlsx", "b.csv"],
            sheet: "둘째",
            headerRow: 3,
            skippedCsv: "out.csv",
            dryRun: true,
            columns: {},
        });
    });

    it("--columns 는 JSON 글자를 받고, 값은 글자로 맞춘다(열 번호도 된다)", () => {
        expect(
            parseImportArgs(["a.csv", "--columns", '{"이름":"매장명","address":"소재지","floor":3}']).columns,
        ).toEqual({ 이름: "매장명", address: "소재지", floor: "3" });
        expect(parseImportArgs(['--columns={"name":"매장명"}']).columns).toEqual({ name: "매장명" });
    });

    it("--columns 는 JSON 파일 경로도 받는다", () => {
        const dir = mkdtempSync(path.join(tmpdir(), "shops-args-"));
        try {
            writeFileSync(path.join(dir, "columns.json"), JSON.stringify({ name: "매장명" }));
            expect(parseImportArgs(["--columns", path.join(dir, "columns.json")]).columns).toEqual({ name: "매장명" });
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("잘못된 옵션은 무엇이 틀렸는지 알려 준다", () => {
        expect(() => parseImportArgs(["--모름"])).toThrow("알 수 없는 옵션입니다: --모름");
        expect(() => parseImportArgs(["--sheet"])).toThrow("--sheet 뒤에 값이 필요합니다.");
        expect(() => parseImportArgs(["--header-row", "0"])).toThrow("--header-row 는 1 이상의 줄 번호여야 합니다.");
        expect(() => parseImportArgs(["--columns", "{깨진 JSON"])).toThrow("--columns 를 읽지 못했습니다");
        expect(() => parseImportArgs(["--columns", '{"전화번호":"전화"}'])).toThrow(
            "--columns 의 칸 이름 '전화번호' 을(를) 알 수 없습니다",
        );
        expect(() => parseImportArgs(["--columns", "[]"])).toThrow("{ 칸 이름: 머리글 } 모양이어야 합니다");
    });
});

describe("건너뛴 줄 CSV", () => {
    it("엑셀로 열 수 있게 BOM 을 붙이고, 쉼표·따옴표·줄바꿈이 든 칸은 따옴표로 감싼다", () => {
        const csv = skippedToCsv([
            { name: '가게A, "본점"', address: "서울 마포구 테스트로 1", floorNote: "2층", reason: "좌표가 없음" },
        ]);
        expect(csv.startsWith("﻿이름,주소,층,업종,위도,경도,까닭\r\n")).toBe(true);
        expect(csv).toContain('"가게A, ""본점""",서울 마포구 테스트로 1,2층,,,,좌표가 없음\r\n');
    });
});

describe("가져오기와 합칠지 확인", () => {
    let dir: string;
    const at = (name: string) => path.join(dir, name);
    const paths = () => ({
        candidates: at("candidates.json"),
        index: at("index.json"),
        review: at("merge-review.json"),
    });
    const read = (file: string) => JSON.parse(readFileSync(at(file), "utf8"));
    const logs: string[] = [];
    const log = (text: string) => logs.push(text);

    beforeEach(() => {
        dir = mkdtempSync(path.join(tmpdir(), "shops-import-"));
        logs.length = 0;
        writeFileSync(
            at("candidates.json"),
            `${JSON.stringify(
                {
                    source: "소상공인시장진흥공단 상가(상권)정보 2026-09",
                    candidates: [
                        {
                            review: "ok",
                            id: "kr-11-440-001",
                            sourceId: "MA01",
                            kind: "gacha",
                            matched: "가챠",
                            name: "가게A 홍대점",
                            address: "서울특별시 마포구 테스트로 1",
                            lat: 37.555,
                            lng: 126.925,
                            sido: "서울특별시",
                            sigungu: "마포구",
                            region: "11440",
                            category: "장난감 소매업",
                            floorNote: "2층",
                        },
                    ],
                },
                null,
                4,
            )}\n`,
        );
        writeFileSync(
            at("index.json"),
            `${JSON.stringify({ schemaVersion: 1, shops: [{ id: "kr-11-440-001", name: "가게A 홍대점", address: "서울특별시 마포구 테스트로 1", lat: 37.555, lng: 126.925 }] }, null, 4)}\n`,
        );
        writeFileSync(
            at("목록.xlsx"),
            makeXlsx([
                {
                    name: "목록",
                    rows: [
                        HEADER,
                        ["가게A", "홍대", "서울 마포구 테스트로 1 3층", 2, 37.5551, 126.9251, "02-000-0000"], // 이미 있음
                        ["가게B", "해운대점", "부산광역시 해운대구 시험로 5", "1층", 35.16, 129.16, ""], // 새 후보
                        ["가게C", "", "대구광역시 중구 시험로 8", "", 35.87, 128.6, ""], // 새 후보
                        ["가게D", "", "서울 마포구 시험로 11", "", null, null, ""], // 좌표 없음
                        ["가게A", "홍익점", "서울 마포구 테스트로 1", "2층", 37.5551, 126.9251, ""], // 애매
                    ],
                },
            ]),
        );
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    it("미리보기(--dry-run)는 보고만 하고 어떤 파일도 바꾸지 않는다", async () => {
        const before = readFileSync(at("candidates.json"), "utf8");
        const plan = await runImport([at("목록.xlsx"), "--dry-run"], paths(), log);
        expect(plan.counts).toEqual({ read: 5, skipped: 1, mergedExisting: 1, mergedInList: 0, held: 1, added: 2 });
        expect(readFileSync(at("candidates.json"), "utf8")).toBe(before);
        expect(existsSync(at("merge-review.json"))).toBe(false);
        expect(logs.join("\n")).toContain("미리보기(파일은 바꾸지 않았습니다)");
        expect(logs.join("\n")).toContain("| 새 후보 (검수 전) | 2 |");
    });

    it("새 후보를 검수 파일에 더하고, 애매한 줄은 합칠지 확인 파일에 따로 둔다. 굿즈샵 목록은 건드리지 않는다", async () => {
        const indexBefore = readFileSync(at("index.json"), "utf8");
        await runImport([at("목록.xlsx")], paths(), log);

        const file = read("candidates.json");
        expect(file.source).toBe("소상공인시장진흥공단 상가(상권)정보 2026-09");
        // 시군구코드 순으로 늘어서고, 이미 있던 후보는 그대로다
        expect(file.candidates.map((each: { name: string; review: string }) => [each.name, each.review])).toEqual([
            ["가게A 홍대점", "ok"],
            ["가게B 해운대점", "todo"],
            ["가게C", "todo"],
        ]);
        const added = file.candidates.filter((each: { kind: string }) => each.kind === "list");
        expect(added.map((each: { region: string }) => each.region).sort()).toEqual(["26350", "27110"]);
        expect(JSON.stringify(file)).not.toContain("000-0000");

        const review = read("merge-review.json");
        expect(review.held).toHaveLength(1);
        expect(review.held[0]).toMatchObject({ decision: "todo", incoming: { name: "가게A 홍익점" } });
        expect(review.held[0].likes[0]).toMatchObject({ where: "후보", id: "kr-11-440-001" });

        expect(readFileSync(at("index.json"), "utf8")).toBe(indexBefore);
    });

    it("같은 파일을 다시 넣어도 후보와 확인 목록이 늘지 않고, 사람이 적은 결정도 지킨다", async () => {
        await runImport([at("목록.xlsx")], paths(), log);
        const review = read("merge-review.json");
        review.held[0].decision = "same";
        writeFileSync(at("merge-review.json"), JSON.stringify(review));
        const candidatesAfterFirst = readFileSync(at("candidates.json"), "utf8");

        await runImport([at("목록.xlsx")], paths(), log);
        expect(readFileSync(at("candidates.json"), "utf8")).toBe(candidatesAfterFirst);
        expect(read("merge-review.json").held).toEqual([expect.objectContaining({ decision: "same" })]);
    });

    it("--skipped 로 건너뛴 줄을 CSV 로 내고, 위도·경도를 채워 다시 넣으면 후보가 된다", async () => {
        await runImport([at("목록.xlsx"), "--skipped", at("건너뜀.csv")], paths(), log);
        const csv = readFileSync(at("건너뜀.csv"), "utf8");
        expect(csv).toContain("가게D,서울 마포구 시험로 11");
        expect(csv).toContain("좌표가 없음");

        // 사람이 위도·경도를 채운다
        writeFileSync(
            at("건너뜀.csv"),
            csv.replace("가게D,서울 마포구 시험로 11,,,,,", "가게D,서울 마포구 시험로 11,,,37.552,126.93,"),
        );
        const plan = await runImport([at("건너뜀.csv")], paths(), log);
        expect(plan.counts).toMatchObject({ read: 1, added: 1, skipped: 0 });
        expect(read("candidates.json").candidates.map((each: { name: string }) => each.name)).toContain("가게D");
    });

    it("합칠지 확인: same 은 올리지 않고, different 는 후보로 올리고, 다 처리하면 확인 파일을 지운다", async () => {
        await runImport([at("목록.xlsx")], paths(), log);
        const review = read("merge-review.json");
        review.held[0].decision = "different";
        writeFileSync(at("merge-review.json"), JSON.stringify(review));

        logs.length = 0;
        expect(runResolve(paths(), log)).toEqual({ added: 1, dropped: 0, kept: 0 });
        expect(existsSync(at("merge-review.json"))).toBe(false);
        expect(logs.join("\n")).toContain("| 다른 가게로 후보에 올림 (검수 전) | 1 |");
        const names = read("candidates.json").candidates.map((each: { name: string }) => each.name);
        expect(names).toContain("가게A 홍익점");
    });

    it("합칠지 확인: 같은 가게로 정한 줄은 기억해 두어, 같은 파일을 다시 넣어도 또 묻지 않는다", async () => {
        await runImport([at("목록.xlsx")], paths(), log);
        const review = read("merge-review.json");
        review.held[0].decision = "same";
        writeFileSync(at("merge-review.json"), JSON.stringify(review));

        expect(runResolve(paths(), log)).toEqual({ added: 0, dropped: 1, kept: 0 });
        expect(read("merge-review.json")).toEqual({ held: [], decided: ["가게A 홍익점|서울 마포구 테스트로 1"] });
        const candidatesAfterResolve = readFileSync(at("candidates.json"), "utf8");
        expect(JSON.parse(candidatesAfterResolve).candidates.map((each: { name: string }) => each.name)).not.toContain(
            "가게A 홍익점",
        );

        const plan = await runImport([at("목록.xlsx")], paths(), log);
        // 처음에 있던 곳 1 + 지난번에 올린 새 후보 2 + 같은 가게로 정한 줄 1
        expect(plan.counts).toMatchObject({ held: 0, added: 0, mergedExisting: 4, skipped: 1 });
        expect(readFileSync(at("candidates.json"), "utf8")).toBe(candidatesAfterResolve);
        expect(read("merge-review.json")).toEqual({ held: [], decided: ["가게A 홍익점|서울 마포구 테스트로 1"] });
    });

    it("합칠지 확인: 아직 정하지 않은 항목은 남긴다", async () => {
        await runImport([at("목록.xlsx")], paths(), log);
        const before = readFileSync(at("candidates.json"), "utf8");
        expect(runResolve(paths(), log)).toEqual({ added: 0, dropped: 0, kept: 1 });
        expect(readFileSync(at("candidates.json"), "utf8")).toBe(before);
        expect(existsSync(at("merge-review.json"))).toBe(true);
    });

    it("합칠지 확인 목록이 없으면 없다고만 알린다", () => {
        expect(runResolve(paths(), log)).toEqual({ added: 0, dropped: 0, kept: 0 });
        expect(logs.join("\n")).toContain("비어 있습니다");
    });

    it("후보 파일이 아직 없어도 새로 만든다", async () => {
        rmSync(at("candidates.json"));
        rmSync(at("index.json"));
        await runImport([at("목록.xlsx")], paths(), log);
        const file = read("candidates.json");
        expect(file.source).toBe("받은 목록(엑셀·CSV)");
        expect(file.candidates).toHaveLength(3);
    });

    it("파일을 안 넘기면 멈춘다", async () => {
        await expect(runImport([], paths(), log)).rejects.toThrow(
            "가져올 엑셀(.xlsx)이나 CSV 파일을 하나 이상 넘겨 주세요.",
        );
    });

    it("올린 후보를 모두 통과시켜 싣기까지 해도 굿즈샵 목록 형식에 맞다", async () => {
        const { applyReviewed } = await import("../../../scripts/shops/candidates.mjs");
        await runImport([at("목록.xlsx")], paths(), log);
        const file = read("candidates.json");
        const { index } = applyReviewed(
            read("index.json"),
            file.candidates.map((each: object) => ({ ...each, review: "ok" })),
        );
        const parsed = shopListSchema.safeParse(index);
        expect(parsed.success ? null : parsed.error.issues[0]).toBeNull();
        // 이미 있던 곳은 그대로, 새로 올린 곳에만 id 가 매겨진다
        const ids = index.shops.map((shop: { id: string }) => shop.id);
        expect(ids).toEqual(expect.arrayContaining(["kr-11-440-001", "kr-26-350-001", "kr-27-110-001"]));
    });
});
