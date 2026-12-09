/*
 * 엑셀·CSV 로 받은 가게 목록 → 검수 후보. 쓰는 법은 scripts/shops/README.md "엑셀·CSV로 받은 목록 넣기".
 *
 * 흐름: 표 → (열 찾기) → 줄마다 가게 → (이미 있는 가게·앞 줄과 견주기) → 합침 / 합칠지 확인 / 새 후보 / 건너뜀
 *
 * 읽는 칸은 TARGETS 에 있는 것뿐이다(이름·지점·주소·층·위도·경도·시도·시군구·시군구코드·업종).
 * 전화번호·대표자 이름·누리집 같은 칸은 있어도 읽지 않고, 어디에도 옮기지 않는다.
 *
 * 여기는 파일을 읽고 쓰지 않는 계산만 둔다. 테스트: src/lib/shops/listImport.test.ts
 */
import path from "node:path";

import { formatFloor, reconcile } from "./dedupe.mjs";
import { locate } from "./regions.mjs";

/**
 * 읽을 칸. 머리글이 `headers` 에 있는 이름과 같으면(공백·기호·대소문자는 무시) 그 열을 쓴다. 앞에 적은 이름이 먼저다.
 * 이름이 다르면 --columns 로 짚어 준다.
 */
export const TARGETS = [
    {
        key: "name",
        label: "이름",
        required: true,
        headers: [
            "가게명",
            "가게이름",
            "매장명",
            "매장이름",
            "점포명",
            "상호명",
            "상호",
            "업소명",
            "업체명",
            "샵명",
            "샵이름",
            "이름",
            "name",
            "shopname",
            "storename",
            "shop",
            "store",
            "title",
        ],
    },
    { key: "branch", label: "지점", headers: ["지점명", "지점", "점명", "branch", "branchname"] },
    {
        key: "address",
        label: "주소",
        required: true,
        headers: [
            "도로명주소",
            "주소",
            "매장주소",
            "가게주소",
            "소재지",
            "소재지주소",
            "지번주소",
            "위치",
            "address",
            "roadaddress",
            "addr",
        ],
    },
    { key: "floor", label: "층", headers: ["층정보", "층수", "층", "floor", "floorinfo"] },
    { key: "lat", label: "위도", headers: ["위도", "lat", "latitude"] },
    { key: "lng", label: "경도", headers: ["경도", "lng", "lon", "long", "longitude"] },
    { key: "sido", label: "시도", headers: ["시도명", "시도", "광역시도", "sido"] },
    { key: "sigungu", label: "시군구", headers: ["시군구명", "시군구", "sigungu"] },
    { key: "region", label: "시군구코드", headers: ["시군구코드", "지역코드", "행정구역코드", "region", "regioncode"] },
    {
        key: "category",
        label: "업종",
        headers: ["상권업종소분류명", "업종명", "업종", "업태", "분류", "카테고리", "category"],
    },
];

/** 머리글 비교용 글자 — 공백·기호를 없애고 소문자로 */
const headerKey = (text) =>
    String(text ?? "")
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[\s_\-./()[\]·:]/g, "");

/** 열 번호(0부터) → 엑셀의 열 이름: 0 → A, 26 → AA */
export function columnLetter(index) {
    let name = "";
    for (let rest = index; rest >= 0; rest = Math.floor(rest / 26) - 1)
        name = String.fromCharCode(65 + (rest % 26)) + name;
    return name;
}

/**
 * 머리글 줄에서 읽을 열을 찾는다.
 * @param {string[]} header 머리글 줄
 * @param {Record<string, string>} [overrides] --columns — 칸 이름(name·address… 또는 이름·주소…) → 머리글 글자나 열 번호(1부터)
 * @returns {{ index: Record<string, number>, used: Array<{ key: string, label: string, header: string, column: string }>, problems: string[], missing: string[] }}
 */
export function detectColumns(header, overrides = {}) {
    const keys = header.map(headerKey);
    /** @type {Record<string, number>} */
    const index = {};
    const taken = new Set();
    const problems = [];

    const wantedOf = (target) => overrides[target.key] ?? overrides[target.label];
    // 짚어 준 열을 먼저 정한다 — 자동으로 찾는 열과 겹치지 않게
    for (const target of TARGETS) {
        const wanted = wantedOf(target);
        if (wanted === undefined || wanted === "") continue;
        let at = keys.indexOf(headerKey(wanted));
        if (at < 0 && /^\d+$/.test(String(wanted).trim()) && Number(wanted) >= 1 && Number(wanted) <= header.length)
            at = Number(wanted) - 1;
        if (at < 0) problems.push(`'${target.label}' 열로 짚은 '${wanted}' 를 머리글에서 찾지 못했습니다`);
        else {
            index[target.key] = at;
            taken.add(at);
        }
    }
    for (const target of TARGETS) {
        if (index[target.key] !== undefined || wantedOf(target) !== undefined) continue;
        for (const name of target.headers) {
            const at = keys.findIndex((key, position) => key === headerKey(name) && !taken.has(position));
            if (at >= 0) {
                index[target.key] = at;
                taken.add(at);
                break;
            }
        }
    }

    const used = TARGETS.filter((target) => index[target.key] !== undefined).map((target) => ({
        key: target.key,
        label: target.label,
        header: header[index[target.key]],
        column: columnLetter(index[target.key]),
    }));
    const missing = TARGETS.filter((target) => target.required && index[target.key] === undefined).map(
        (target) => target.key,
    );
    return { index, used, problems, missing };
}

/** 위쪽 열 줄 가운데 머리글로 가장 그럴듯한 줄 번호(0부터). 읽을 칸을 가장 많이 찾은 줄이고, 같으면 위쪽이다 */
export function findHeaderRow(rows, overrides = {}) {
    let best = 0;
    let bestScore = -1;
    for (let at = 0; at < Math.min(rows.length, 10); at += 1) {
        const { used, missing } = detectColumns(rows[at], overrides);
        const score = used.length * 2 + (missing.length === 0 ? 1 : 0);
        if (score > bestScore) {
            best = at;
            bestScore = score;
        }
    }
    return best;
}

/** 한국 안의 좌표인지(제주·울릉·독도 포함) */
const inKorea = (lat, lng) => lat >= 32.5 && lat <= 39.5 && lng >= 124 && lng <= 132.5;

/** 좌표 글자 → { value } | { empty } | { bad } */
function parseCoordinate(text) {
    if (text === "") return { empty: true };
    const value = Number(text);
    return Number.isFinite(value) ? { value } : { bad: text };
}

/**
 * @typedef {object} ImportRecord 받은 줄에서 읽은 가게 한 곳
 * @property {string} from 어느 파일 몇 번째 줄인지 — "가게목록.xlsx 5행"
 * @property {string} name 지점이 따로 있으면 붙인 이름
 * @property {string} address
 * @property {string} [floorNote]
 * @property {number} [lat]
 * @property {number} [lng]
 * @property {string} [category]
 * @property {string} [sido]
 * @property {string} [sigungu]
 * @property {string} [region]
 * @property {string} [problem] 후보로 올릴 수 없는 좌표 문제. 있으면 합치는 데는 쓰되 올리지는 않는다
 * @property {string} [regionProblem] 시군구를 알아내지 못한 까닭. 시군구코드가 없으면 올리지 않는다
 */

/**
 * 표 하나를 가게 줄로 바꾼다.
 * @param {string[][]} rows 머리글 줄을 포함한 표
 * @param {{ file: string, columns?: Record<string, string>, headerRow?: number }} context headerRow: 머리글이 있는 줄(1부터). 없으면 위쪽에서 찾는다
 */
export function readRecords(rows, { file, columns = {}, headerRow }) {
    const at = headerRow ? headerRow - 1 : findHeaderRow(rows, columns);
    const header = rows[at] ?? [];
    const found = detectColumns(header, columns);
    const base = path.basename(file);
    if (found.missing.length > 0) {
        const names = found.missing.map((key) => TARGETS.find((target) => target.key === key)?.label).join("·");
        const seen = header.filter(Boolean).join(", ") || "(머리글이 비어 있음)";
        return {
            fatal: `${base}: '${names}' 열을 찾지 못했습니다. 읽은 머리글(${at + 1}행): ${seen} — --columns 로 짚어 주세요(예: --columns '{"이름":"매장명","주소":"소재지"}').`,
        };
    }

    const { index } = found;
    /** @type {ImportRecord[]} */
    const records = [];
    const skipped = [];
    let read = 0;
    let floorUnread = 0;
    for (let row = at + 1; row < rows.length; row += 1) {
        const cells = rows[row];
        if (cells.every((cell) => cell === "")) continue;
        read += 1;
        const cell = (key) => (index[key] === undefined ? "" : String(cells[index[key]] ?? "").trim());
        const from = `${base} ${row + 1}행`;

        const shop = cell("name");
        const branch = cell("branch");
        const address = cell("address");
        if (!shop || !address) {
            skipped.push({ from, name: shop, address, reason: shop ? "주소가 없음" : "이름이 없음" });
            continue;
        }

        /** @type {ImportRecord} */
        const record = { from, name: branch && !shop.includes(branch) ? `${shop} ${branch}` : shop, address };

        const floorText = cell("floor");
        const floor = formatFloor(floorText);
        if (floor) record.floorNote = floor;
        else if (floorText) floorUnread += 1;
        const category = cell("category");
        if (category) record.category = category;

        // 좌표 — 둘 다 있고 한국 안일 때만 쓴다. 이상한 값은 올리지 않고 까닭을 남긴다
        const lat = parseCoordinate(cell("lat"));
        const lng = parseCoordinate(cell("lng"));
        if ("value" in lat && "value" in lng) {
            if (inKorea(lat.value, lng.value)) {
                record.lat = lat.value;
                record.lng = lng.value;
            } else record.problem = "좌표가 한국 밖입니다(위도·경도 열이 바뀌었는지 확인)";
        } else if ("bad" in lat || "bad" in lng) {
            record.problem = `좌표를 읽을 수 없음(${["bad" in lat ? lat.bad : "", "bad" in lng ? lng.bad : ""].filter(Boolean).join(", ")})`;
        } else if ("empty" in lat !== "empty" in lng) record.problem = "위도·경도 중 하나만 있음";

        // 시도·시군구·시군구코드
        const where = locate(address, { sido: cell("sido"), sigungu: cell("sigungu"), region: cell("region") });
        if (where.ok) {
            record.sido = where.sido;
            record.sigungu = where.sigungu;
            record.region = where.region;
        } else record.regionProblem = where.reason;

        records.push(record);
    }
    return { records, skipped, read, floorUnread, used: found.used, problems: found.problems, headerRow: at + 1 };
}

/**
 * 후보 파일에 올릴 모양으로 바꾼다. 상가정보에서 뽑은 후보와 같은 칸을 쓰고, 까닭(`kind`)은 "list",
 * 걸린 낱말 자리(`matched`)에는 받은 곳(파일 이름과 줄)을 적는다. 상가업소번호(`sourceId`)는 없다.
 * @param {ImportRecord & { lat: number, lng: number, sido: string, sigungu: string, region: string }} record
 */
export function toImportCandidate(record) {
    return {
        review: /** @type {const} */ ("todo"),
        kind: /** @type {const} */ ("list"),
        matched: record.from,
        name: record.name,
        address: record.address,
        lat: record.lat,
        lng: record.lng,
        sido: record.sido,
        sigungu: record.sigungu,
        region: record.region,
        ...(record.category ? { category: record.category } : {}),
        ...(record.floorNote ? { floorNote: record.floorNote } : {}),
    };
}

/**
 * 이미 있는 가게 목록 — 지도(굿즈샵 목록)와 검수 파일의 후보를 한 줄로 이어 비교할 수 있게 한다.
 * 후보로 있고 id 가 매겨진 곳은 지도에도 있으므로 한 번만 센다.
 * @param {{ shops: Array<{ id: string, name: string, address: string, floorNote?: string, lat: number, lng: number }> }} index
 * @param {Array<{ id?: string, review: string, note?: string, name: string, address: string, floorNote?: string, lat: number, lng: number }>} candidates
 * @returns {import("./dedupe.mjs").Known[]}
 */
export function knownPlaces(index, candidates) {
    const ids = new Set(candidates.map((each) => each.id).filter(Boolean));
    const onMap = index.shops
        .filter((shop) => !ids.has(shop.id))
        .map((shop) => ({
            where: /** @type {const} */ ("지도"),
            id: shop.id,
            name: shop.name,
            address: shop.address,
            floorNote: shop.floorNote,
            lat: shop.lat,
            lng: shop.lng,
        }));
    const reviewed = candidates.map((each) => ({
        where: /** @type {const} */ ("후보"),
        id: each.id,
        review: /** @type {"todo" | "ok" | "no"} */ (each.review),
        note: each.note,
        name: each.name,
        address: each.address,
        floorNote: each.floorNote,
        lat: each.lat,
        lng: each.lng,
    }));
    return [...onMap, ...reviewed];
}

/**
 * 받은 표들을 이미 있는 가게와 견주어 계획을 세운다. 파일은 건드리지 않는다.
 * `settled` 는 합칠지 확인에서 "같은 가게"로 이미 정한 줄(`placeKey`)이다 — 같은 파일을 다시 넣어도 또 묻지 않는다.
 * @param {{ tables: Array<{ file: string, rows: string[][] }>, known: import("./dedupe.mjs").Known[], columns?: Record<string, string>, headerRow?: number, rules?: object, settled?: Set<string> }} input
 */
export function planImport({ tables, known, columns = {}, headerRow, rules, settled = new Set() }) {
    const files = [];
    const skipped = [];
    const records = [];
    let read = 0;
    let floorUnread = 0;
    for (const table of tables) {
        const result = readRecords(table.rows, { file: table.file, columns, headerRow });
        if ("fatal" in result) throw new Error(result.fatal);
        files.push({ file: table.file, headerRow: result.headerRow, used: result.used, problems: result.problems });
        read += result.read;
        floorUnread += result.floorUnread;
        skipped.push(...result.skipped);
        records.push(...result.records);
    }

    // 합칠지 확인에서 같은 가게로 정한 줄은 다시 견주지 않고 합친 줄로 센다
    const decided = records.filter((record) => settled.has(placeKey(record)));
    const open = records.filter((record) => !settled.has(placeKey(record)));
    const { added, merged, held } = reconcile(known, open, rules);
    for (const record of decided) {
        const reason = "합칠지 확인에서 같은 가게로 정함";
        merged.push({
            record,
            into: { where: "확인 결과", name: record.name, address: record.address, reason },
            reason,
        });
    }

    /** 후보로 올릴 수 있는 줄인가 — 좌표와 시군구코드가 있어야 굿즈샵 id 를 매기고 지도에 찍을 수 있다 */
    const blocker = (record) => {
        if (record.problem) return record.problem;
        if (!Number.isFinite(record.lat) || !Number.isFinite(record.lng))
            return "좌표가 없음(위도·경도를 채워 다시 넣어 주세요)";
        if (!record.region) return record.regionProblem ?? "시군구를 알 수 없음";
        return undefined;
    };

    const skippedOf = (record, reason) => ({
        from: record.from,
        name: record.name,
        address: record.address,
        ...(record.floorNote ? { floorNote: record.floorNote } : {}),
        ...(record.category ? { category: record.category } : {}),
        reason,
    });

    const candidates = [];
    for (const record of added) {
        const reason = blocker(record);
        if (reason) skipped.push(skippedOf(record, reason));
        else candidates.push(toImportCandidate(record));
    }
    const holdList = [];
    for (const each of held) {
        const reason = blocker(each.record);
        if (reason) {
            skipped.push(skippedOf(each.record, `${reason} — 비슷한 곳도 있음(${each.likes[0].name})`));
        } else {
            holdList.push({
                decision: /** @type {const} */ ("todo"),
                reason: each.reason,
                likes: each.likes,
                incoming: toImportCandidate(each.record),
            });
        }
    }

    const mergedExisting = merged.filter((each) => each.into.where !== "이번 자료");
    const mergedInList = merged.filter((each) => each.into.where === "이번 자료");
    return {
        files,
        read,
        floorUnread,
        skipped,
        candidates,
        held: holdList,
        merged: { existing: mergedExisting, inList: mergedInList },
        counts: {
            read,
            skipped: skipped.length,
            mergedExisting: mergedExisting.length,
            mergedInList: mergedInList.length,
            held: holdList.length,
            added: candidates.length,
        },
    };
}

/* ───────── 합칠지 확인 파일(merge-review.json) ───────── */

export const DECISIONS = ["todo", "same", "different"];

/** 같은 줄인지 알아보는 열쇠 — 이름과 주소 */
export const placeKey = (place) => `${place.name}|${place.address}`;
/** 합칠지 확인 항목의 열쇠 */
export const heldKey = (entry) => placeKey(entry.incoming);

/**
 * 합칠지 확인 목록에 새 항목을 더한다. 이미 있는 항목(같은 이름·주소)은 사람이 적은 결정을 지키려고 그대로 둔다.
 * @param {Array<{ decision: string, incoming: { name: string, address: string } }>} current
 * @param {Array<{ decision: string, incoming: { name: string, address: string } }>} found
 */
export function mergeHeld(current, found) {
    const keys = new Set(current.map(heldKey));
    const added = found.filter((each) => !keys.has(heldKey(each)));
    return { held: [...current, ...added], added };
}

/**
 * 합칠지 확인 목록의 결정을 적용한다.
 * - same: 같은 가게다 → 후보에 올리지 않고 목록에서 뺀다
 * - different: 다른 가게다 → 후보(검수 전)로 올리고 목록에서 뺀다
 * - todo: 아직 정하지 않음 → 그대로 둔다
 * @template {{ decision: string, incoming: object & { name: string, address: string } }} H
 * @param {H[]} held
 * @returns {{ keep: H[], addCandidates: H["incoming"][], dropped: H[] }}
 */
export function resolveHeld(held) {
    const wrong = held.filter((each) => !DECISIONS.includes(each.decision));
    if (wrong.length > 0) {
        const list = wrong.map((each) => `'${each.incoming.name}'(${String(each.decision)})`).join(", ");
        throw new Error(`decision 은 ${DECISIONS.join(" · ")} 중 하나여야 합니다: ${list}`);
    }
    // 같은 줄이 여러 번 올라 있어도(여러 가게와 닮은 경우) 한 곳으로 센다. same 이 하나라도 있으면 올리지 않는다
    const sameKeys = new Set(held.filter((each) => each.decision === "same").map(heldKey));
    const addCandidates = [];
    const seen = new Set();
    for (const each of held) {
        if (each.decision !== "different" || sameKeys.has(heldKey(each)) || seen.has(heldKey(each))) continue;
        seen.add(heldKey(each));
        addCandidates.push(each.incoming);
    }
    return {
        keep: held.filter((each) => each.decision === "todo"),
        addCandidates,
        dropped: held.filter((each) => each.decision === "same"),
    };
}

/* ───────── 결과 보고 ───────── */

const cut = (text, length = 40) => (text.length > length ? `${text.slice(0, length - 1)}…` : text);
const cellText = (text) => String(text).replace(/\|/g, "/").replace(/\s+/g, " ");

/** 마크다운 표 */
function table(head, rows) {
    return [
        `| ${head.join(" | ")} |`,
        `|${head.map(() => "---").join("|")}|`,
        ...rows.map((row) => `| ${row.map(cellText).join(" | ")} |`),
    ].join("\n");
}

function likeText(like) {
    const head = like.id
        ? `${like.where} ${like.id}`
        : like.where === "후보"
          ? `후보(${like.review ?? "?"})`
          : like.where;
    const meters = like.meters === undefined ? "" : `, ${Math.round(like.meters)}m`;
    return `${head}: ${like.name} — ${like.address}${like.floorNote ? ` ${like.floorNote}` : ""}${meters}`;
}

/**
 * 계획을 사람이 읽는 보고로 바꾼다(마크다운). 표 하나로 몇 곳을 읽고 합치고 올렸는지 한눈에 보인다.
 * @param {ReturnType<typeof planImport>} plan
 * @param {{ dryRun?: boolean, listLimit?: number }} [options]
 */
export function formatReport(plan, { dryRun = false, listLimit = 30 } = {}) {
    const { counts } = plan;
    const out = [];
    out.push(dryRun ? "## 가게 목록 가져오기 — 미리보기(파일은 바꾸지 않았습니다)" : "## 가게 목록 가져오기 결과");
    out.push("");
    out.push(
        table(
            ["구분", "곳"],
            [
                ["읽은 줄", counts.read],
                ["이미 있어서 합침 (지도·검수 파일·확인 결과)", counts.mergedExisting],
                ["받은 줄끼리 겹쳐서 합침", counts.mergedInList],
                ["합칠지 확인 (애매해서 따로 둠)", counts.held],
                ["새 후보 (검수 전)", counts.added],
                ["건너뜀", counts.skipped],
            ],
        ),
    );

    for (const each of plan.files) {
        out.push("");
        out.push(`**${path.basename(each.file)}** — 머리글 ${each.headerRow}행에서 읽은 열`);
        out.push(each.used.map((column) => `${column.label} ← '${column.header}'(${column.column})`).join(", "));
        for (const problem of each.problems) out.push(`- 주의: ${problem}`);
    }
    if (plan.floorUnread > 0) out.push(`\n층 글자를 읽지 못한 줄 ${plan.floorUnread}곳은 층 없이 처리했습니다.`);

    if (plan.held.length > 0) {
        out.push("");
        out.push("### 합칠지 확인 — 같은 가게인지 사람이 정해 주세요");
        out.push(
            table(
                ["받은 줄", "닮은 곳", "까닭"],
                plan.held.map((each) => [
                    `${each.incoming.name} — ${each.incoming.address} (${each.incoming.matched})`,
                    each.likes.map(likeText).join(" / "),
                    each.reason,
                ]),
            ),
        );
    }

    const rejected = plan.merged.existing.filter((each) => each.into.review === "no");
    if (rejected.length > 0) {
        out.push("");
        out.push("### 예전에 검수에서 뺀 곳과 같아서 올리지 않은 줄");
        out.push(
            table(
                ["받은 줄", "예전에 뺀 곳"],
                rejected.map((each) => [
                    `${each.record.name} (${each.record.from})`,
                    `${each.into.name}${each.into.note ? ` — ${each.into.note}` : ""}`,
                ]),
            ),
        );
    }

    if (plan.skipped.length > 0) {
        out.push("");
        out.push("### 건너뛴 줄");
        out.push(
            table(
                ["줄", "이름", "까닭"],
                plan.skipped
                    .slice(0, listLimit)
                    .map((each) => [each.from, cut(each.name || "(이름 없음)"), each.reason]),
            ),
        );
        if (plan.skipped.length > listLimit) out.push(`…외 ${plan.skipped.length - listLimit}곳`);
    }

    if (plan.candidates.length > 0) {
        out.push("");
        out.push("### 새 후보");
        const lines = plan.candidates
            .slice(0, listLimit)
            .map(
                (each) =>
                    `- ${each.name} — ${each.address}${each.floorNote ? ` ${each.floorNote}` : ""} (${each.sigungu})`,
            );
        out.push(lines.join("\n"));
        if (plan.candidates.length > listLimit) out.push(`…외 ${plan.candidates.length - listLimit}곳`);
    }
    return out.join("\n");
}
