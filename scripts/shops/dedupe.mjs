/*
 * 가게 중복 판정 — 이름·주소·좌표·층으로 "같은 가게인지"를 가려, 받은 목록을 이미 있는 가게와 합친다.
 * 엑셀·CSV 가져오기(scripts/shops/list-import.mjs)가 쓴다. 기준은 scripts/shops/README.md "겹치는 가게 합치기".
 *
 * 판정은 셋 중 하나다.
 *   same      확실히 같은 가게 — 이름이 같고(거의 같고) 주소가 같거나 바로 옆(기본 40m 안)이다. 합친다
 *   maybe     같을 수도 있다 — 사람이 보고 정한다. 합치지 않고 따로 낸다
 *   different 다른 가게
 *
 * 여기는 파일을 읽고 쓰지 않는 계산만 둔다. 테스트: src/lib/shops/dedupe.test.ts
 */
import { findSido } from "./regions.mjs";

/** 판정 기준. 부르는 쪽에서 바꿀 수 있다 */
export const DEFAULT_OPTIONS = {
    /** 이 안이면 "같은 자리"로 본다(m). 지도 서비스마다 좌표가 몇십 m 어긋나므로 너무 좁게 잡지 않는다 */
    sameMeters: 40,
    /** 이름이 같은데 이 안이면 주소 표기만 다른 같은 가게일 수 있다고 본다(m) */
    nearMeters: 300,
    /** 주소 글자가 같아도 이만큼 떨어져 있으면 같은 곳이라 하지 않는다(m). 좌표나 주소가 틀렸거나 시도가 빠진 주소("중구")일 수 있다 */
    farMeters: 2000,
    /** 이름이 이 점수 이상이면 "같은 이름" */
    sameName: 0.85,
    /** 이름이 이 점수 이상이면 "비슷한 이름" */
    likeName: 0.6,
};

/* ───────── 이름 ───────── */

const BRACKETS = /\([^)]*\)|\[[^\]]*\]|【[^】]*】|<[^>]*>|「[^」]*」/g;
const BRACKET_MARKS = /[()[\]【】<>「」]/g;

/** 같은 낱말의 다른 표기를 하나로 — 가챠·갓챠·가차 / 샵·숍 */
function unifySpelling(text) {
    return text
        .replace(/갓챠|가차/g, "가챠")
        .replace(/gacha/g, "가챠")
        .replace(/숍|shop/g, "샵");
}

/** 이름 끝의 지점 표기("홍대점", "본점", "직영점", "지점")에서 "점"을 뗀다. 남는 글자가 한 자뿐이면 그대로 둔다 */
function stripBranchTail(text) {
    const cut = text.replace(/(?:직영점|가맹점|본점|지점|점)$/, "");
    return cut.length >= 2 ? cut : text;
}

/** 글자와 숫자만 남긴다 — 공백·점·가운뎃점·하이픈 같은 차이를 무시한다 */
const squeeze = (text) => stripBranchTail(unifySpelling(text.replace(/[^\p{L}\p{N}]/gu, "")));

/**
 * 이름을 비교용 글자로 바꾼다. 괄호 안 글자를 뺀 것과 넣은 것, 두 가지를 돌려준다
 * ("시로상점 (시로가챠)"는 "시로상"과 "시로상시로가챠" 둘로 비교한다).
 * 대소문자, 공백·기호, 지점 표기("홍대점"의 "점"), 가챠/갓챠/가차, 샵/숍 의 차이를 무시한다.
 * @param {string} raw
 * @returns {string[]}
 */
export function nameKeys(raw) {
    const text = String(raw ?? "")
        .normalize("NFKC")
        .toLowerCase();
    const keys = [text.replace(BRACKETS, " "), text.replace(BRACKET_MARKS, " ")].map(squeeze).filter(Boolean);
    return [...new Set(keys)];
}

/** 이름에 든 숫자 — "홍대 1호점"과 "홍대 2호점"은 다른 가게이므로 판정에 쓴다 */
function digitsOf(raw) {
    const text = String(raw ?? "")
        .normalize("NFKC")
        .replace(BRACKETS, " ");
    return (text.match(/\d+/g) ?? []).join("-");
}

function bigrams(text) {
    const grams = [];
    for (let at = 0; at < text.length - 1; at += 1) grams.push(text.slice(at, at + 2));
    return grams;
}

/** 두 글자씩 끊어 겹치는 정도(Sørensen–Dice). 0~1 */
function dice(a, b) {
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return 0;
    const left = new Map();
    for (const gram of bigrams(a)) left.set(gram, (left.get(gram) ?? 0) + 1);
    let shared = 0;
    for (const gram of bigrams(b)) {
        const count = left.get(gram) ?? 0;
        if (count > 0) {
            shared += 1;
            left.set(gram, count - 1);
        }
    }
    return (2 * shared) / (a.length - 1 + (b.length - 1));
}

/** 한쪽 이름이 다른 쪽에 통째로 들어 있는 정도 — "가챠오션"과 "가챠오션홍대". 짧은 쪽이 세 글자 이상일 때만 본다 */
function containment(a, b) {
    const [short, long] = a.length <= b.length ? [a, b] : [b, a];
    if (short.length < 3 || !long.includes(short)) return 0;
    return Math.min(0.95, 0.7 + 0.3 * (short.length / long.length));
}

/**
 * 두 이름이 얼마나 닮았는지 0~1. 입력은 nameKeys 의 결과다.
 * @param {string[]} a
 * @param {string[]} b
 */
export function nameSimilarity(a, b) {
    let best = 0;
    for (const left of a) for (const right of b) best = Math.max(best, dice(left, right), containment(left, right));
    return best;
}

/* ───────── 주소 ───────── */

/** 층·호처럼 건물 안의 위치를 가리키는 낱말 */
const UNIT_TOKEN = /^(?:(?:지하)?\d+(?:[~-]\d+)?층|b\d+(?:층|f)?|\d+f|\d+호|지하)$/i;
/** 번지·건물번호 — "134", "13-2" */
const NUMBER_TOKEN = /^\d+(?:-\d+)?(?:번지)?$/;
/** 건물번호·번지 앞에 오는 낱말의 끝 — 도로명(로·길)이나 동·리 */
const BEFORE_NUMBER = /[로길동리가읍면]$/;

/**
 * 주소를 비교용으로 바꾼다. 시도(줄임말로 맞춤)와 나머지를 나눠 돌려준다.
 * - 괄호 안(동 이름·건물 이름), 쉼표 뒤, 층·호, 건물번호 뒤의 글자(건물 이름 등)는 뺀다
 * - 공백 차이("어울마당로 134"/"어울마당로134")와 "서울특별시"/"서울시"/"서울" 차이를 무시한다
 * - 지번 주소와 도로명 주소는 같은 곳이어도 같게 만들지 못한다 — 그때는 좌표(거리)로 가린다
 * @param {string} raw
 * @returns {{ sido: string | undefined, key: string }}
 */
export function normalizeAddress(raw) {
    const text = String(raw ?? "")
        .normalize("NFKC")
        .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
        .split(",")[0]
        .replace(/^\s*\d{5}\s+/, "")
        // "어울마당로134" 처럼 붙은 건물번호를 띄운다. "와우산로29길"의 29 는 길 이름이라 둔다
        .replace(/([로길])(\d+)(?!\d*[로길번])/g, "$1 $2");
    let tokens = text.split(/\s+/).filter(Boolean);

    const sido = findSido(tokens[0]);
    if (sido) tokens = tokens.slice(1);
    // "창원시 성산구" — 구가 이어지는 시 이름은 뗀다("성산구"만 적은 주소와 맞추려고)
    tokens = tokens.filter((token, at) => !(token.endsWith("시") && tokens[at + 1]?.endsWith("구")));
    tokens = tokens.filter((token) => !UNIT_TOKEN.test(token));

    // 건물번호(번지)까지만 본다 — 그 뒤는 건물 이름·상세 위치다
    const numberAt = tokens.findIndex(
        (token, at) => at > 0 && NUMBER_TOKEN.test(token) && BEFORE_NUMBER.test(tokens[at - 1]),
    );
    if (numberAt >= 0) tokens = tokens.slice(0, numberAt + 1);

    const key = tokens
        .join("")
        .replace(/번지/g, "")
        .replace(/[^\p{L}\p{N}-]/gu, "")
        .toLowerCase();
    return { sido: sido?.short, key };
}

/** 두 주소가 같은지 — 시도가 둘 다 있으면 같아야 한다 */
function sameAddress(a, b) {
    if (!a.key || a.key !== b.key) return false;
    return !a.sido || !b.sido || a.sido === b.sido;
}

/* ───────── 층 ───────── */

/**
 * 층 글자를 숫자 모음으로 바꾼다. 지하는 음수다. "2층"·"2F"·"2" → {2}, "지하 1층"·"B1"·"지1" → {-1}, "1~2층" → {1, 2}.
 * 읽지 못하면 undefined.
 * @param {unknown} raw
 * @returns {Set<number> | undefined}
 */
export function parseFloors(raw) {
    const text = String(raw ?? "")
        .normalize("NFKC")
        .toLowerCase()
        .replace(/\s+/g, "")
        .replace(/층|f/g, "");
    if (!text) return undefined;

    const floors = new Set();
    for (const part of text.split(/[,/·&]|및/)) {
        if (!part) continue;
        let found;
        if ((found = /^(?:지하|b|지)(\d*)$/.exec(part))) floors.add(-(found[1] ? Number(found[1]) : 1));
        else if ((found = /^-(\d+)$/.exec(part))) floors.add(-Number(found[1]));
        else if ((found = /^(\d+)$/.exec(part))) floors.add(Number(found[1]));
        else if ((found = /^(?:지하|b)(\d+)[~-](\d+)$/.exec(part))) {
            floors.add(-Number(found[1]));
            for (let floor = 1; floor <= Number(found[2]) && floor <= 30; floor += 1) floors.add(floor);
        } else if ((found = /^(\d+)[~-](\d+)$/.exec(part)) && Number(found[2]) - Number(found[1]) <= 30) {
            for (let floor = Number(found[1]); floor <= Number(found[2]); floor += 1) floors.add(floor);
        } else return undefined;
    }
    floors.delete(0);
    return floors.size > 0 ? floors : undefined;
}

/**
 * 층을 지도에 쓰는 글자로 바꾼다 — "2F"·"2" → "2층", "B1"·"지1" → "지하 1층", "1~2층" → "1~2층". 읽지 못하면 undefined.
 * @param {unknown} raw
 * @returns {string | undefined}
 */
export function formatFloor(raw) {
    const floors = parseFloors(raw);
    if (!floors) return undefined;
    const list = [...floors].sort((a, b) => a - b);
    const label = (floor) => (floor > 0 ? `${floor}층` : `지하 ${-floor}층`);
    if (list.length === 1) return label(list[0]);
    const run = list.every((floor, at) => at === 0 || floor === list[at - 1] + 1);
    if (run && list[0] > 0) return `${list[0]}~${list[list.length - 1]}층`;
    if (run && list[list.length - 1] < 0) return `지하 ${-list[list.length - 1]}~${-list[0]}층`;
    return list.map(label).join(", ");
}

/** 둘 다 층을 알고 겹치는 층이 하나도 없으면 다른 층이다 */
function floorsConflict(a, b) {
    if (!a || !b) return false;
    return ![...a].some((floor) => b.has(floor));
}

/* ───────── 거리 ───────── */

/**
 * 두 좌표 사이의 거리(m, 지구를 구로 본 값).
 * @param {{ lat: number, lng: number }} a
 * @param {{ lat: number, lng: number }} b
 */
export function distanceMeters(a, b) {
    const rad = (degree) => (degree * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/* ───────── 판정 ───────── */

/**
 * @typedef {object} Place 가게 한 곳. 좌표가 없는 줄도 이름·주소로 비교할 수 있다
 * @property {string} name
 * @property {string} address
 * @property {string} [floorNote]
 * @property {number} [lat]
 * @property {number} [lng]
 */

/**
 * 비교하려고 한 번만 계산해 두는 값
 * @param {Place} place
 */
export function profileOf(place) {
    const hasPoint = Number.isFinite(place.lat) && Number.isFinite(place.lng);
    return {
        keys: nameKeys(place.name),
        digits: digitsOf(place.name),
        address: normalizeAddress(place.address),
        floors: parseFloors(place.floorNote),
        point: hasPoint
            ? { lat: /** @type {number} */ (place.lat), lng: /** @type {number} */ (place.lng) }
            : undefined,
    };
}

/**
 * 두 가게가 같은지 가린다. 입력은 profileOf 의 결과다.
 * 주소가 다르고 가깝지도 않으면 이름은 따져 보지 않고 바로 다르다고 한다(그때 nameScore 는 0).
 * @param {ReturnType<typeof profileOf>} a
 * @param {ReturnType<typeof profileOf>} b
 * @param {Partial<typeof DEFAULT_OPTIONS>} [options]
 * @returns {{ verdict: "same" | "maybe" | "different", reason: string, nameScore: number, meters: number | undefined }}
 */
export function judge(a, b, options = {}) {
    const rule = { ...DEFAULT_OPTIONS, ...options };
    const sameText = sameAddress(a.address, b.address);
    const meters = a.point && b.point ? distanceMeters(a.point, b.point) : undefined;
    const apart = meters !== undefined && meters > rule.farMeters;
    const sameAddr = sameText && !apart;
    const near = meters !== undefined && meters <= rule.nearMeters;

    const scoreOf = () => {
        const score = nameSimilarity(a.keys, b.keys);
        // "1호점"과 "2호점"처럼 숫자가 다르면 다른 가게다
        return a.digits && b.digits && a.digits !== b.digits ? Math.min(score, 0.5) : score;
    };
    if (!sameAddr && !near) {
        // 주소 글자는 같은데 좌표가 멀다 — 이름까지 같으면 좌표나 주소가 틀렸을 수 있으니 사람이 본다
        if (sameText && apart && scoreOf() >= rule.sameName) {
            return {
                verdict: "maybe",
                reason: "이름과 주소 글자는 같은데 좌표가 멀리 떨어져 있음",
                nameScore: scoreOf(),
                meters,
            };
        }
        // 주소가 다르고 가깝지도 않으면 이름이 같아도 다른 지점이다 — 이름은 따져 보지 않는다(수천 줄을 견줄 때 빠르게 하려고)
        return { verdict: "different", reason: "주소가 다르고 가깝지 않음", nameScore: 0, meters };
    }

    const nameScore = scoreOf();

    const sameSpot = sameAddr || (meters !== undefined && meters <= rule.sameMeters);
    const otherFloor = floorsConflict(a.floors, b.floors);
    const sameFloor = Boolean(a.floors && b.floors) && !otherFloor;
    const away = meters === undefined ? "" : `${Math.round(meters)}m`;
    const result = (verdict, reason) => ({ verdict, reason, nameScore, meters });

    if (nameScore >= rule.sameName) {
        const same = nameScore === 1 ? "이름이 같고" : "이름이 거의 같고";
        if (sameSpot) {
            if (otherFloor) return result("maybe", "이름과 위치는 같은데 층이 다름");
            return result("same", sameAddr ? `${same} 주소가 같음` : `${same} 바로 옆(${away})`);
        }
        return result("maybe", `${same} 주소는 다르지만 가까움(${away})`);
    }
    if (nameScore >= rule.likeName) {
        if (sameSpot && !otherFloor) return result("maybe", "이름이 비슷하고 같은 곳");
        return result("different", "이름이 비슷하지만 위치나 층이 다름");
    }
    // 이름이 다르다 — 같은 주소·같은 층인데 이름만 다르면 이름이 바뀌었을 수 있다
    if (sameSpot && sameFloor) return result("maybe", "이름은 다르지만 같은 주소·같은 층");
    return result("different", "이름이 다름");
}

/* ───────── 합치기 ───────── */

/**
 * @typedef {object} Known 이미 있는 가게 한 곳 — 지도(굿즈샵 목록)나 검수 파일의 후보
 * @property {string} name
 * @property {string} address
 * @property {string} [floorNote]
 * @property {number} [lat]
 * @property {number} [lng]
 * @property {"지도" | "후보"} where 어디에 있는지
 * @property {string} [id] 굿즈샵 id(있으면)
 * @property {"todo" | "ok" | "no"} [review] 후보의 검수 결과
 * @property {string} [note] 후보를 검수하며 남긴 말(왜 뺐는지 등)
 */

/**
 * @typedef {object} Like 받은 줄과 닮은 곳
 * @property {string} where "지도" · "후보" · "이번 자료"
 * @property {string} name
 * @property {string} address
 * @property {string} [floorNote]
 * @property {string} [id]
 * @property {string} [review]
 * @property {string} [note]
 * @property {number} [meters]
 * @property {string} reason
 */

/** 이미 있는 것에 없는 칸만 받은 줄에서 채운다. 있는 값은 덮어쓰지 않는다 */
function fill(target, extra) {
    for (const key of ["floorNote", "lat", "lng", "category", "sido", "sigungu", "region"]) {
        if ((target[key] === undefined || target[key] === "") && extra[key] !== undefined && extra[key] !== "") {
            target[key] = extra[key];
        }
    }
}

const describe = (entry) => ({
    where: entry.where ?? "이번 자료",
    name: entry.name,
    address: entry.address,
    ...(entry.floorNote ? { floorNote: entry.floorNote } : {}),
    ...(entry.id ? { id: entry.id } : {}),
    ...(entry.review ? { review: entry.review } : {}),
    ...(entry.note ? { note: entry.note } : {}),
});

/**
 * 받은 줄을 순서대로 이미 있는 가게와 견주어 셋으로 나눈다.
 * - merged: 같은 가게라서 합침. 이미 있는 곳과 같거나, 앞에서 받은 줄과 같다(앞 줄에 없는 칸만 채운다)
 * - held: 같을 수도 있어서 합치지 않고 따로 둠(합칠지 확인). 닮은 곳을 함께 돌려준다
 * - added: 새 가게
 * 앞에서 새 가게로 남긴 줄과 보류한 줄도 뒤 줄과 견준다 — 같은 파일 안의 중복도 이렇게 잡힌다.
 * 이미 있는 것은 고치지 않는다(검수 결과·매긴 id·사람이 고친 이름은 그대로).
 * @template {Place} T
 * @param {Known[]} existing
 * @param {T[]} incoming 받은 줄. 돌려주는 줄은 복사본이다
 * @param {Partial<typeof DEFAULT_OPTIONS>} [options]
 */
export function reconcile(existing, incoming, options = {}) {
    /** @type {Array<{ record: T, like: ReturnType<typeof describe>, profile: ReturnType<typeof profileOf>, origin: "existing" | "incoming" | "held" }>} */
    const pool = existing.map((entry) => ({
        record: /** @type {T} */ (entry),
        like: describe(entry),
        profile: profileOf(entry),
        origin: "existing",
    }));
    /** @type {T[]} */
    const added = [];
    /** @type {Array<{ record: T, into: Like, reason: string }>} */
    const merged = [];
    /** @type {Array<{ record: T, likes: Like[], reason: string }>} */
    const held = [];

    for (const original of incoming) {
        const record = { ...original };
        const profile = profileOf(record);
        const hits = [];
        for (const other of pool) {
            const result = judge(profile, other.profile, options);
            if (result.verdict !== "different") hits.push({ other, ...result });
        }
        // 이름이 가장 닮고 가장 가까운 순
        hits.sort((a, b) => b.nameScore - a.nameScore || (a.meters ?? Infinity) - (b.meters ?? Infinity));
        const same = hits.find((hit) => hit.verdict === "same");

        if (same) {
            if (same.other.origin !== "existing") {
                fill(same.other.record, record);
                same.other.profile = profileOf(same.other.record);
            }
            merged.push({
                record,
                into: { ...same.other.like, meters: same.meters, reason: same.reason },
                reason: same.reason,
            });
            continue;
        }

        const maybe = hits.filter((hit) => hit.verdict === "maybe");
        if (maybe.length > 0) {
            const likes = maybe
                .slice(0, 3)
                .map((hit) => ({ ...hit.other.like, meters: hit.meters, reason: hit.reason }));
            held.push({ record, likes, reason: maybe[0].reason });
            pool.push({ record, like: describe({ ...record, where: undefined }), profile, origin: "held" });
            continue;
        }

        added.push(record);
        pool.push({ record, like: describe({ ...record, where: undefined }), profile, origin: "incoming" });
    }
    return { added, merged, held };
}
