/*
 * 엑셀·CSV 로 받은 가게 목록을 검수 후보로 넣는 명령(find-candidates.mjs 의 import · resolve).
 * 파일을 읽고 쓰는 일만 여기서 하고, 계산은 list-import.mjs · dedupe.mjs 에 있다.
 *
 *   import <파일>... [--columns <JSON 또는 파일>] [--sheet <이름|번호>] [--header-row <번호>] [--skipped <CSV>] [--dry-run]
 *   resolve        합칠지 확인 목록(merge-review.json)에 적은 결정을 적용한다
 *
 * 테스트: src/lib/shops/importCommand.test.ts
 */
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

import { mergeCandidates } from "./candidates.mjs";
import { TARGETS, formatReport, heldKey, knownPlaces, mergeHeld, planImport, resolveHeld } from "./list-import.mjs";
import { readTable } from "./read-table.mjs";

const VALUE_FLAGS = ["--columns", "--sheet", "--header-row", "--skipped"];

const readJsonIf = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined);

/**
 * 합칠지 확인 파일 — held: 아직 사람이 보지 않은(또는 결정만 적고 resolve 하지 않은) 항목,
 * decided: 같은 가게로 정해 올리지 않은 줄(`이름|주소`). 같은 파일을 다시 import 해도 또 묻지 않으려고 기억해 둔다.
 */
function readReview(file) {
    const review = readJsonIf(file) ?? {};
    return {
        held: Array.isArray(review.held) ? review.held : [],
        decided: Array.isArray(review.decided) ? review.decided : [],
    };
}
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 4)}\n`);

/** --columns 의 값 — JSON 글자이거나 JSON 파일 경로. 칸 이름은 name·address… 나 이름·주소… */
function loadColumns(value) {
    let columns;
    try {
        columns = /^\s*[[{]/.test(value) ? JSON.parse(value) : JSON.parse(readFileSync(value, "utf8"));
    } catch (error) {
        throw new Error(
            `--columns 를 읽지 못했습니다(JSON 이거나 JSON 파일 경로여야 합니다): ${error instanceof Error ? error.message : error}`,
        );
    }
    if (columns === null || typeof columns !== "object" || Array.isArray(columns))
        throw new Error("--columns 는 { 칸 이름: 머리글 } 모양이어야 합니다.");
    const names = TARGETS.flatMap((target) => [target.key, target.label]);
    for (const [key, header] of Object.entries(columns)) {
        if (!names.includes(key))
            throw new Error(
                `--columns 의 칸 이름 '${key}' 을(를) 알 수 없습니다. 쓸 수 있는 이름: ${TARGETS.map((target) => `${target.label}(${target.key})`).join(", ")}`,
            );
        if (typeof header !== "string" && typeof header !== "number")
            throw new Error(`--columns 의 '${key}' 값은 머리글 글자나 열 번호여야 합니다.`);
        columns[key] = String(header);
    }
    return columns;
}

/**
 * import 의 명령줄 인자를 읽는다. `--옵션 값` 과 `--옵션=값` 둘 다 된다.
 * @param {string[]} argv
 */
export function parseImportArgs(argv) {
    const files = [];
    const options = {
        files,
        columns: {},
        sheet: undefined,
        headerRow: undefined,
        skippedCsv: undefined,
        dryRun: false,
    };
    for (let at = 0; at < argv.length; at += 1) {
        const arg = argv[at];
        if (arg === "--dry-run") {
            options.dryRun = true;
        } else if (arg.startsWith("--")) {
            const equals = arg.indexOf("=");
            const flag = equals < 0 ? arg : arg.slice(0, equals);
            if (!VALUE_FLAGS.includes(flag)) throw new Error(`알 수 없는 옵션입니다: ${flag}`);
            const value = equals < 0 ? argv[(at += 1)] : arg.slice(equals + 1);
            if (value === undefined || value === "") throw new Error(`${flag} 뒤에 값이 필요합니다.`);
            if (flag === "--columns") options.columns = loadColumns(value);
            else if (flag === "--sheet") options.sheet = value;
            else if (flag === "--skipped") options.skippedCsv = value;
            else {
                const row = Number(value);
                if (!Number.isInteger(row) || row < 1) throw new Error("--header-row 는 1 이상의 줄 번호여야 합니다.");
                options.headerRow = row;
            }
        } else files.push(arg);
    }
    return options;
}

/** 엑셀로 열 수 있는 CSV(UTF-8 BOM). 건너뛴 줄을 채워서 다시 넣을 수 있게 같은 머리글(이름·주소·층·업종·위도·경도)을 쓴다 */
export function skippedToCsv(skipped) {
    const quote = (value) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
    const rows = [
        ["이름", "주소", "층", "업종", "위도", "경도", "까닭"],
        ...skipped.map((each) => [
            each.name ?? "",
            each.address ?? "",
            each.floorNote ?? "",
            each.category ?? "",
            "",
            "",
            each.reason,
        ]),
    ];
    return `﻿${rows.map((row) => row.map(quote).join(",")).join("\r\n")}\r\n`;
}

/**
 * 엑셀·CSV 를 읽어 후보 파일에 더한다.
 * @param {string[]} argv import 뒤의 인자
 * @param {{ candidates: string, index: string, review: string }} paths 후보 파일·굿즈샵 목록·합칠지 확인 파일
 * @param {(text: string) => void} [log]
 */
export async function runImport(argv, paths, log = console.log) {
    const options = parseImportArgs(argv);
    if (options.files.length === 0) throw new Error("가져올 엑셀(.xlsx)이나 CSV 파일을 하나 이상 넘겨 주세요.");

    const tables = [];
    for (const file of options.files) tables.push({ file, rows: await readTable(file, { sheet: options.sheet }) });

    const current = readJsonIf(paths.candidates) ?? { source: "", candidates: [] };
    const index = readJsonIf(paths.index) ?? { shops: [] };
    const review = readReview(paths.review);
    const plan = planImport({
        tables,
        known: knownPlaces(index, current.candidates),
        columns: options.columns,
        headerRow: options.headerRow,
        settled: new Set(review.decided),
    });
    log(formatReport(plan, { dryRun: options.dryRun }));

    if (options.dryRun) {
        log("\n파일은 바꾸지 않았습니다. 결과가 맞으면 --dry-run 없이 다시 실행해 주세요.");
        return plan;
    }

    const merged = mergeCandidates(current.candidates, plan.candidates, []);
    writeJson(paths.candidates, {
        ...current,
        source: current.source || "받은 목록(엑셀·CSV)",
        candidates: merged.candidates,
    });
    const todo = merged.candidates.filter((each) => each.review === "todo").length;
    log(`\n후보 ${merged.candidates.length}곳 (검수 전 ${todo}곳) → ${path.relative(process.cwd(), paths.candidates)}`);

    const { held, added } = mergeHeld(review.held, plan.held);
    if (held.length > 0) {
        writeJson(paths.review, { held, decided: review.decided });
        log(
            `합칠지 확인 ${held.length}곳(이번에 ${added.length}곳 더함) → ${path.relative(process.cwd(), paths.review)} — 각 항목의 decision 을 same(같은 가게) 또는 different(다른 가게)로 고친 뒤 resolve 를 실행해 주세요.`,
        );
    }
    if (options.skippedCsv && plan.skipped.length > 0) {
        writeFileSync(options.skippedCsv, skippedToCsv(plan.skipped));
        log(
            `건너뛴 ${plan.skipped.length}곳 → ${options.skippedCsv} — 위도·경도 등을 채워 이 파일을 다시 import 하면 됩니다.`,
        );
    }
    return plan;
}

/**
 * 합칠지 확인 파일의 결정을 적용한다.
 * @param {{ candidates: string, index: string, review: string }} paths
 * @param {(text: string) => void} [log]
 */
export function runResolve(paths, log = console.log) {
    const review = readReview(paths.review);
    if (review.held.length === 0) {
        log("합칠지 확인 목록이 비어 있습니다.");
        return { added: 0, dropped: 0, kept: 0 };
    }
    const { keep, addCandidates, dropped } = resolveHeld(review.held);

    const current = readJsonIf(paths.candidates) ?? { source: "", candidates: [] };
    const merged = mergeCandidates(current.candidates, addCandidates, []);
    writeJson(paths.candidates, {
        ...current,
        source: current.source || "받은 목록(엑셀·CSV)",
        candidates: merged.candidates,
    });
    // 같은 가게로 정한 줄은 기억해 둔다. 기억할 것도 남은 항목도 없으면 파일을 지운다
    const decided = [...new Set([...review.decided, ...dropped.map(heldKey)])].sort();
    if (keep.length > 0 || decided.length > 0) writeJson(paths.review, { held: keep, decided });
    else unlinkSync(paths.review);

    log(
        [
            "## 합칠지 확인 결과",
            "",
            "| 구분 | 곳 |",
            "|---|---|",
            `| 같은 가게로 합침 (올리지 않음) | ${dropped.length} |`,
            `| 다른 가게로 후보에 올림 (검수 전) | ${merged.added.length} |`,
            `| 아직 정하지 않음 | ${keep.length} |`,
        ].join("\n"),
    );
    return { added: merged.added.length, dropped: dropped.length, kept: keep.length };
}
