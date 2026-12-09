/*
 * 지역 이름 → 시군구코드(5자리). 엑셀·CSV 로 받은 가게 목록의 주소에서 `region` 을 알아낸다.
 * 굿즈샵 id(kr-시도-시군구-번호)가 이 코드로 만들어진다(scripts/shops/README.md "굿즈샵 id").
 *
 * 서울·부산·대구와 창원(2026-12-09 사용자 결정: 서울·부산·대구 중심으로 채운다)만 담았다.
 * 서울은 이 저장소의 상가정보 후보(candidates.json)의 시군구코드와 같고, 부산·대구·창원은 도로명주소의
 * 건물관리번호 앞 10자리(법정동코드)로 맞춰 봤다(2026-12-09). 다른 지역이 필요하면 아래 표에 줄을 더한다.
 *
 * 여기는 파일을 읽고 쓰지 않는 계산만 둔다. 테스트: src/lib/shops/listImport.test.ts
 */

/**
 * 시도 이름과 줄임말. 주소를 비교할 때 서로 다른 표기("서울특별시"·"서울시"·"서울")를 같게 본다.
 * 광주는 "광주시"를 줄임말로 쓰지 않는다 — 경기도 광주시와 헷갈린다.
 */
export const SIDO = [
    { full: "서울특별시", short: "서울", aliases: ["서울시"] },
    { full: "부산광역시", short: "부산", aliases: ["부산시"] },
    { full: "대구광역시", short: "대구", aliases: ["대구시"] },
    { full: "인천광역시", short: "인천", aliases: ["인천시"] },
    { full: "광주광역시", short: "광주", aliases: [] },
    { full: "대전광역시", short: "대전", aliases: ["대전시"] },
    { full: "울산광역시", short: "울산", aliases: ["울산시"] },
    { full: "세종특별자치시", short: "세종", aliases: ["세종시"] },
    { full: "경기도", short: "경기", aliases: [] },
    { full: "강원특별자치도", short: "강원", aliases: ["강원도"] },
    { full: "충청북도", short: "충북", aliases: [] },
    { full: "충청남도", short: "충남", aliases: [] },
    { full: "전북특별자치도", short: "전북", aliases: ["전라북도"] },
    { full: "전라남도", short: "전남", aliases: [] },
    { full: "경상북도", short: "경북", aliases: [] },
    { full: "경상남도", short: "경남", aliases: [] },
    { full: "제주특별자치도", short: "제주", aliases: ["제주도"] },
];

/** 시도 이름(정식·줄임·옛 이름)으로 SIDO 의 한 줄을 찾는다. 없으면 undefined */
export function findSido(name) {
    const text = String(name ?? "").replace(/\s+/g, "");
    if (!text) return undefined;
    return SIDO.find((each) => each.full === text || each.short === text || each.aliases.includes(text));
}

/**
 * 시군구코드표. 이름은 상가정보의 시군구명과 같게 적는다(창원은 "창원시 성산구").
 * @type {Array<{ sido: string, sigungu: Array<[string, string]> }>}
 */
export const REGIONS = [
    {
        sido: "서울특별시",
        sigungu: [
            ["종로구", "11110"],
            ["중구", "11140"],
            ["용산구", "11170"],
            ["성동구", "11200"],
            ["광진구", "11215"],
            ["동대문구", "11230"],
            ["중랑구", "11260"],
            ["성북구", "11290"],
            ["강북구", "11305"],
            ["도봉구", "11320"],
            ["노원구", "11350"],
            ["은평구", "11380"],
            ["서대문구", "11410"],
            ["마포구", "11440"],
            ["양천구", "11470"],
            ["강서구", "11500"],
            ["구로구", "11530"],
            ["금천구", "11545"],
            ["영등포구", "11560"],
            ["동작구", "11590"],
            ["관악구", "11620"],
            ["서초구", "11650"],
            ["강남구", "11680"],
            ["송파구", "11710"],
            ["강동구", "11740"],
        ],
    },
    {
        sido: "부산광역시",
        sigungu: [
            ["중구", "26110"],
            ["서구", "26140"],
            ["동구", "26170"],
            ["영도구", "26200"],
            ["부산진구", "26230"],
            ["동래구", "26260"],
            ["남구", "26290"],
            ["북구", "26320"],
            ["해운대구", "26350"],
            ["사하구", "26380"],
            ["금정구", "26410"],
            ["강서구", "26440"],
            ["연제구", "26470"],
            ["수영구", "26500"],
            ["사상구", "26530"],
            ["기장군", "26710"],
        ],
    },
    {
        sido: "대구광역시",
        sigungu: [
            ["중구", "27110"],
            ["동구", "27140"],
            ["서구", "27170"],
            ["남구", "27200"],
            ["북구", "27230"],
            ["수성구", "27260"],
            ["달서구", "27290"],
            ["달성군", "27710"],
            ["군위군", "27720"],
        ],
    },
    {
        sido: "경상남도",
        sigungu: [
            ["창원시 의창구", "48121"],
            ["창원시 성산구", "48123"],
            ["창원시 마산합포구", "48125"],
            ["창원시 마산회원구", "48127"],
            ["창원시 진해구", "48129"],
        ],
    },
];

/** 지원하는 시도 이름 — 안내 문구에 쓴다 */
export const SUPPORTED_SIDO = REGIONS.map((each) => each.sido);

/** 주소 한 줄을 공백으로 나눈 낱말들. 괄호 안(동 이름, 건물 이름)과 쉼표 뒤(층·호)는 뺀다 */
function addressTokens(address) {
    return String(address ?? "")
        .normalize("NFKC")
        .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
        .split(",")[0]
        .split(/\s+/)
        .filter(Boolean);
}

/** 말한 이름("성산구", "창원시 성산구")과 맞는 시군구 한 줄. 없으면 undefined */
function matchSigungu(group, spoken) {
    const text = String(spoken ?? "")
        .replace(/\s+/g, " ")
        .trim();
    if (!text) return undefined;
    return group.sigungu.find(([name]) => name === text || name.endsWith(` ${text}`));
}

/** 칸에 적힌 시군구, 없으면 주소 앞쪽 낱말에서 처음 맞는 시군구 */
function pickSigungu(group, hintSigungu, tokens) {
    const hinted = matchSigungu(group, hintSigungu);
    if (hinted) return hinted;
    for (const token of tokens.slice(0, 5)) {
        const row = matchSigungu(group, token);
        if (row) return row;
    }
    return undefined;
}

/**
 * 주소(와 있으면 시도·시군구·시군구코드 칸)에서 시도·시군구·시군구코드를 알아낸다.
 * - 시군구코드 칸이 5자리면 그대로 쓴다. 표에 있으면 이름도 표의 것을 쓴다
 * - 시도는 칸 → 주소 첫 낱말 순으로 찾고, 없으면 시군구 이름이 표에서 하나뿐일 때만 정한다("중구"는 셋이라 못 정한다)
 * - 표에 없는 지역은 알아내지 못한다고 돌려준다. 짐작하지 않는다
 * @param {string} address
 * @param {{ sido?: string, sigungu?: string, region?: string }} [hint] 엑셀의 시도·시군구·시군구코드 칸
 * @returns {{ ok: true, sido: string, sigungu: string, region: string } | { ok: false, reason: string }}
 */
export function locate(address, hint = {}) {
    const tokens = addressTokens(address);
    const given = String(hint.region ?? "").trim();
    const hintedRegion = /^\d{5}$/.test(given) ? given : undefined;

    // 1) 시군구코드 칸이 있으면 표에서 이름을 찾아 맞춘다
    if (hintedRegion) {
        for (const group of REGIONS) {
            const row = group.sigungu.find(([, code]) => code === hintedRegion);
            if (row) return { ok: true, sido: group.sido, sigungu: row[0], region: hintedRegion };
        }
        const sido = (findSido(hint.sido) ?? findSido(tokens[0]))?.full;
        const sigungu = String(hint.sigungu ?? "").trim() || tokens[1];
        if (sido && sigungu) return { ok: true, sido, sigungu, region: hintedRegion };
        return {
            ok: false,
            reason: `시군구코드 ${hintedRegion} 의 시도·시군구를 알 수 없음(시도·시군구 열도 넣어 주세요)`,
        };
    }

    // 2) 시도를 찾는다 — 칸, 주소 첫 낱말
    const named = findSido(hint.sido) ?? findSido(tokens[0]);
    if (named) {
        const group = REGIONS.find((each) => each.sido === named.full);
        if (!group) {
            return {
                ok: false,
                reason: `${named.full}는 시군구코드표에 없음(scripts/shops/regions.mjs 에 줄을 더하거나 시군구코드 열을 넣어 주세요)`,
            };
        }
        const row = pickSigungu(group, hint.sigungu, tokens);
        if (!row) return { ok: false, reason: `${group.sido} 에서 시군구를 알 수 없음` };
        return { ok: true, sido: group.sido, sigungu: row[0], region: row[1] };
    }

    // 3) 시도를 모르면 시군구 이름이 표 전체에서 하나뿐일 때만 정한다
    const found = [];
    for (const group of REGIONS) {
        const row = pickSigungu(group, hint.sigungu, tokens);
        if (row) found.push({ sido: group.sido, sigungu: row[0], region: row[1] });
    }
    if (found.length === 1) return { ok: true, ...found[0] };
    if (found.length > 1) {
        const where = found.map((each) => `${each.sido} ${each.sigungu}`).join(" / ");
        return { ok: false, reason: `시도를 알 수 없음(${where} 중 어디인지)` };
    }
    return { ok: false, reason: `시군구를 알 수 없음(지원: ${SUPPORTED_SIDO.join("·")})` };
}
