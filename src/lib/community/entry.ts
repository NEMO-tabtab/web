/**
 * 함께 만드는 굿즈 정보의 한 항목(#503) — 시리즈(브랜드·작품·상품 라인)나 캐릭터 하나.
 *
 * 누구나 초안을 등록하고, 이미 등록된 것을 고치고 싶은 사람은 고친 모양을 '제안'한다. 제안은 현재 정보와 좌우로 견주어
 * 사람들이 더 나은 쪽을 고른다(`./vote`, `./registry`). 사진은 받지 않는다 — 이용 권리를 확인하지 못했다(결정 기록 0005).
 *
 * 칸은 도감 형식(docs/catalog.md)과 맞췄다: 이름·별칭(aliases)·만든 곳(maker)·구성(lineup)·출처(sources).
 * 사진 AI(#501)가 모르는 작은 시리즈를 알아보도록 생김새(look)와 닮아서 헷갈리는 것(lookalikes)을 더했다.
 */

export const ENTRY_TYPES = ["시리즈", "캐릭터"] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

export const ORIGINS = ["한국", "일본", "중국", "미국", "유럽", "그 밖"] as const;

export interface EntryFields {
    /** 시리즈(브랜드·작품·상품 라인) 또는 캐릭터 */
    type: EntryType;
    /** 한국에서 부르는 이름. 필수 */
    name: string;
    /** 원문·영어 이름·줄임말 등 다른 이름 */
    aliases: string[];
    /** 어느 작품·시리즈에 속하는지 */
    parent: string;
    /** 만든 나라. `ORIGINS` 중 하나이거나 빈 문자열 */
    origin: string;
    /** 만든 곳 */
    maker: string;
    /** 주로 나오는 굿즈 종류 — 피규어, 인형… */
    kind: string;
    /** 생김새 — 색, 모양, 눈·입, 몸이나 박스에 적힌 글자 */
    look: string;
    /** 닮아서 헷갈리는 것의 이름 */
    lookalikes: string[];
    /** 구성 — 캐릭터나 종류 이름 */
    lineup: string[];
    /** 확인한 곳 — 공식 페이지 주소나 어디서 봤는지 */
    sources: string[];
    /** 그 밖에 알리고 싶은 것 */
    note: string;
}

export type FieldKey = keyof EntryFields;

export const EMPTY_FIELDS: EntryFields = {
    type: "시리즈",
    name: "",
    aliases: [],
    parent: "",
    origin: "",
    maker: "",
    kind: "",
    look: "",
    lookalikes: [],
    lineup: [],
    sources: [],
    note: "",
};

export interface FieldDef {
    key: FieldKey;
    /** 화면에 적는 이름 */
    label: string;
    /** choice = 고르기, text = 한 줄, long = 여러 줄, list = 쉼표로 나눈 목록 */
    shape: "choice" | "text" | "long" | "list";
    hint?: string;
    placeholder?: string;
    /** 한 칸(목록이면 항목 하나)의 글자 수 위 */
    max: number;
}

/** 목록 칸의 항목 수 위 */
export const LIST_LIMIT = 12;

/** 칸의 차례와 설명. 등록 창·견주는 창·시험이 모두 이것을 따른다 */
export const FIELD_DEFS: readonly FieldDef[] = [
    { key: "type", label: "무엇인가요", shape: "choice", max: 8 },
    {
        key: "name",
        label: "이름",
        shape: "text",
        hint: "한국에서 부르는 이름",
        placeholder: "예: 미스터 두낫띵",
        max: 60,
    },
    {
        key: "aliases",
        label: "원문·다른 이름",
        shape: "list",
        hint: "원제, 영어 이름, 줄임말을 쉼표로 나눠 적어요",
        placeholder: "예: Mr. Donothing",
        max: 60,
    },
    { key: "parent", label: "소속", shape: "text", hint: "어느 작품·시리즈에 속하나요", max: 60 },
    { key: "origin", label: "나라", shape: "choice", max: 10 },
    { key: "maker", label: "만든 곳", shape: "text", placeholder: "예: Dreams Inc.", max: 60 },
    { key: "kind", label: "주로 나오는 굿즈", shape: "text", placeholder: "예: 피규어", max: 40 },
    {
        key: "look",
        label: "생김새",
        shape: "long",
        hint: "색, 모양, 눈·입, 몸이나 박스에 적힌 글자. 보이는 것만 적어요",
        placeholder: "예: 하얗고 매끈한 콩 모양, 점 눈 두 개, 입 없음",
        max: 200,
    },
    {
        key: "lookalikes",
        label: "닮아서 헷갈리는 것",
        shape: "list",
        hint: "이름을 쉼표로 나눠 적어요",
        max: 60,
    },
    { key: "lineup", label: "구성", shape: "list", hint: "캐릭터나 종류 이름을 쉼표로 나눠 적어요", max: 60 },
    { key: "sources", label: "확인한 곳", shape: "list", hint: "공식 페이지 주소나 어디서 봤는지", max: 120 },
    { key: "note", label: "그 밖에", shape: "long", max: 300 },
];

export const FIELD_LABEL: Record<FieldKey, string> = Object.fromEntries(
    FIELD_DEFS.map((def) => [def.key, def.label]),
) as Record<FieldKey, string>;

/** 목록 글을 나누는 기본 글자 — 쉼표·줄바꿈·세미콜론 */
const LIST_SEPARATORS = /[\n,，、;；]+/;

/** 줄바꿈으로만 나눈다 — 확인한 곳처럼 쉼표가 글 안에 들어갈 수 있는 칸 */
export const LINE_SEPARATOR = /\n+/;

/** 나눈 목록. 빈 것은 빼고, 같은 것은 처음 하나만 남긴다 */
export function parseList(text: string, max = 60, separator: RegExp = LIST_SEPARATORS): string[] {
    return cleanList(text.split(separator), max);
}

export const listText = (list: readonly string[]) => list.join(", ");

/** 글자 하나하나를 비교용으로 맞춘다 — 띄어쓰기·문장부호·전각·대소문자는 무시 */
export function normalizeKey(text: string): string {
    return text
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[\s·・\-_.,!?'"“”‘’()[\]【】「」『』:：;；/\\&]+/g, "");
}

function cleanText(value: unknown, max: number): string {
    if (typeof value !== "string") return "";
    const text = value
        .normalize("NFC")
        .replace(/\p{Cc}+/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max)
        // 글자를 자르다 이모지 반쪽이 남았으면 버린다
        .replace(/[\uD800-\uDBFF]$/, "")
        .trim();
    return text;
}

function cleanList(value: unknown, max: number): string[] {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const kept: string[] = [];
    for (const item of value) {
        const text = cleanText(item, max);
        const key = normalizeKey(text);
        if (!text || !key || seen.has(key)) continue;
        seen.add(key);
        kept.push(text);
        if (kept.length === LIST_LIMIT) break;
    }
    return kept;
}

const maxOf = (key: FieldKey) => FIELD_DEFS.find((def) => def.key === key)?.max ?? 60;

/** 입력을 칸마다 다듬는다. 모르는 값은 빈 칸으로 둔다 */
export function cleanFields(input: Partial<EntryFields>): EntryFields {
    const type = ENTRY_TYPES.find((each) => each === input.type) ?? "시리즈";
    const origin = ORIGINS.find((each) => each === input.origin) ?? "";
    return {
        type,
        name: cleanText(input.name, maxOf("name")),
        aliases: cleanList(input.aliases, maxOf("aliases")),
        parent: cleanText(input.parent, maxOf("parent")),
        origin,
        maker: cleanText(input.maker, maxOf("maker")),
        kind: cleanText(input.kind, maxOf("kind")),
        look: cleanText(input.look, maxOf("look")),
        lookalikes: cleanList(input.lookalikes, maxOf("lookalikes")),
        lineup: cleanList(input.lineup, maxOf("lineup")),
        sources: cleanList(input.sources, maxOf("sources")),
        note: cleanText(input.note, maxOf("note")),
    };
}

/** 등록할 수 없는 까닭. 없으면 빈 목록 */
export function validateFields(fields: EntryFields): string[] {
    const problems: string[] = [];
    if (!fields.name) problems.push("이름을 적어 주세요.");
    return problems;
}

/** 칸 하나를 화면에 적을 글로 — 목록은 가운뎃점으로 잇고, 비었으면 빈 문자열 */
export function fieldText(key: FieldKey, fields: EntryFields): string {
    const value = fields[key];
    return Array.isArray(value) ? value.join(" · ") : value;
}

/** 칸 하나를 견주기 위한 값 — 목록은 차례를 따지지 않는다 */
function compareKey(key: FieldKey, fields: EntryFields): string {
    const value = fields[key];
    if (Array.isArray(value)) {
        return value.map(normalizeKey).filter(Boolean).sort().join("\u0000");
    }
    return key === "type" || key === "origin" ? value : normalizeKey(value);
}

/** 두 모양에서 다른 칸. 띄어쓰기·대소문자·목록의 차례만 다른 것은 같은 것으로 본다 */
export function diffKeys(a: EntryFields, b: EntryFields): FieldKey[] {
    return FIELD_DEFS.map((def) => def.key).filter((key) => compareKey(key, a) !== compareKey(key, b));
}

export const sameFields = (a: EntryFields, b: EntryFields) => diffKeys(a, b).length === 0;

/**
 * 이미 등록된 것 가운데 이름이 같거나 닮은 것 — 새로 등록하기 전에 "혹시 이것인가요?"로 알려 중복을 줄인다.
 * 이름·다른 이름이 같으면 가장 닮은 것이고, 세 글자 이상이 서로 들어 있으면 그다음이다.
 */
export function findSimilar<T extends { fields: EntryFields }>(
    entries: readonly T[],
    fields: Pick<EntryFields, "name" | "aliases">,
    max = 3,
): T[] {
    const mine = [fields.name, ...fields.aliases].map(normalizeKey).filter(Boolean);
    if (mine.length === 0) return [];
    return entries
        .map((entry) => {
            const theirs = [entry.fields.name, ...entry.fields.aliases].map(normalizeKey).filter(Boolean);
            let score = 0;
            for (const a of mine) {
                for (const b of theirs) {
                    if (a === b) score = Math.max(score, 3);
                    else if (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a))) {
                        score = Math.max(score, 2);
                    }
                }
            }
            return { entry, score };
        })
        .filter((each) => each.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, max)
        .map((each) => each.entry);
}
