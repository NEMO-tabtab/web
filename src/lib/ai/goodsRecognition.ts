/**
 * 물건 알아보기(#277, #279) — 오린 물건 그림을 보고 어떤 작품의 어떤 캐릭터인지, 어떤 종류의 굿즈인지,
 * 어디서 만들었는지 알아낸다.
 *
 * 앱(`./client`)과 서버 함수(`src/app/api/ai/goods-recognition/`)가 함께 쓰는 주소와 형식이다.
 * 밖으로 나가는 것은 배경을 지운 물건 그림 한 장뿐이다(결정 기록 0011).
 */

import { z } from "zod";

import { isKoreanOrEnglish, tidyContributionText } from "@/lib/api/barcode";
import { isValidGtin } from "@/lib/barcode/scan";

export const GOODS_RECOGNITION_PATH = "/api/ai/goods-recognition";

/** 보내는 그림의 긴 변(px). 무엇인지 알아보는 데는 이 정도면 충분하고, 작을수록 한도를 덜 쓴다 */
export const GOODS_IMAGE_EDGE = 512;

/** base64 글자 수의 위(약 300KB). 512px JPEG 는 보통 30~80KB 다 */
export const GOODS_IMAGE_MAX_CHARS = 400_000;

export const goodsRecognitionRequestSchema = z.object({
    /** JPEG 의 base64. `data:` 머리말은 붙이지 않는다 */
    image: z.string().min(1).max(GOODS_IMAGE_MAX_CHARS),
});

/**
 * 가챠에서 흔한 굿즈 종류(#378). 카테고리는 여기서 먼저 고른다. 목록에 맞는 것이 없으면 AI 가 알맞은 짧은 말을 정한다.
 * 목록이 바뀌면 프롬프트가 이 상수를 가져다 쓰므로 함께 바뀐다.
 * 흔한 순서로 적는다 — 앞의 여덟 개는 등록 화면에 늘 보이는 카테고리이기도 하다(`@/lib/categories`, #493).
 * 앞쪽의 차례를 바꾸면 등록 화면의 선택지가 바뀌므로 그쪽 시험이 알려 준다.
 *
 * 한국에서 부르는 이름을 따른다(2026-12-08 사용자):
 * - '마스코트'는 종류 이름으로 잘 쓰지 않아 넣지 않았다(시리즈 이름에는 "치이카와 마스코트"처럼 쓰인다)
 * - 고리가 달린 것은 소재와 상관없이 그냥 '키링'이다(인형 키링도 키링). 소재로 나누는 것이 아니라 아크릴만 특이해서 '아크릴 키링'으로 따로 부른다
 */
export const GACHA_CATEGORIES = [
    "피규어",
    "인형",
    "키링",
    "아크릴 키링",
    "스트랩",
    "아크릴 스탠드",
    "캔뱃지",
    "스티커",
    "카드",
    "키캡",
    "미니어처",
    "문구",
    "액세서리",
    "파우치",
] as const;

export type GachaCategory = (typeof GACHA_CATEGORIES)[number];

/**
 * 가챠 밖의 굿즈 종류(#501) — 아이돌·영상·생활 굿즈. 기본 칩에는 없고 AI 추천과 '전체 보기'에서만 나온다.
 * 포토카드는 가챠의 '카드'(카드 게임·캐릭터 카드)와 가른다: 사진이 인쇄된 작은 카드다.
 */
export const EXTRA_CATEGORIES = ["포토카드", "앨범", "응원봉", "슬로건", "포스터", "책", "쿠션", "의류", "컵"] as const;

export type ExtraCategory = (typeof EXTRA_CATEGORIES)[number];

/** AI 가 먼저 고르는 굿즈 종류 전체. 가챠 종류가 앞이다 */
export const GOODS_CATEGORIES = [...GACHA_CATEGORIES, ...EXTRA_CATEGORIES] as const;

export type GoodsCategory = (typeof GOODS_CATEGORIES)[number];

/** 닮은 후보 한 가지 — 작품(또는 시리즈)·캐릭터·만든 곳. 모르는 칸은 빈다 */
const alternativeSchema = z.object({
    title: z.string().optional(),
    character: z.string().optional(),
    brand: z.string().optional(),
});

/**
 * 모르는 칸은 빠진다. 다 모르면 빈 객체다.
 * 칸의 차례가 곧 AI 가 답을 쓰는 차례다(`prompt.ts` 의 `FORM` 과 같아야 한다 — 시험이 어긋남을 알려 준다).
 */
export const goodsRecognitionSchema = z.object({
    /** 작품·시리즈·캐릭터 브랜드, 아이돌·버튜버 굿즈라면 그룹·소속. 한국어로 옮긴 이름 */
    title: z.string().optional(),
    /** `title` 의 원문(일본어·중국어 등). 한국어 이름과 다를 때만(#501) */
    titleOriginal: z.string().optional(),
    /** 캐릭터·멤버 이름. 한국어로 옮긴 이름 */
    character: z.string().optional(),
    /** `character` 의 원문 */
    characterOriginal: z.string().optional(),
    /**
     * 닮아서 가리지 못한 다른 후보 — 가장 알맞은 것은 `title`·`character` 에 있고 여기에는 그 밖의 것을 최대 둘(#501).
     * 모양이 틀려도(배열이 아니면) 이 칸만 버리고 나머지 답은 살린다.
     */
    alternatives: z.array(alternativeSchema).optional().catch(undefined),
    /** 작품·캐릭터를 얼마나 확신하는지 — high, medium, low */
    confidence: z.string().optional(),
    /** 굿즈의 종류 — 카테고리 칸에 들어간다. 피규어, 인형, 키링… */
    kind: z.string().optional(),
    /**
     * 어울릴 만한 다른 카테고리 — `kind` 말고 최대 둘(#493). 등록 화면의 'AI 추천' 줄에 나온다.
     * 모양이 틀려도(배열이 아니면) 이 칸만 버리고 나머지 답은 살린다 — 덤으로 받는 칸 때문에 알아본 것을 잃지 않게 한다.
     */
    otherKinds: z.array(z.string()).optional().catch(undefined),
    /** 만든 곳 — 반다이, 팝마트… 그림에서 알 수 있을 때만 */
    brand: z.string().optional(),
    /** 바코드 숫자 — 모든 자리가 또렷하게 보일 때만 */
    barcode: z.string().optional(),
    /** 포장을 뜯지 않았다고 분명히 보일 때만 "NEW" */
    status: z.string().optional(),
});

export type GoodsRecognition = z.infer<typeof goodsRecognitionSchema>;

export type GoodsAlternative = z.infer<typeof alternativeSchema>;

export type Confidence = "high" | "medium" | "low";

/** base64 로 적힌 JPEG 인가 — 글자 종류와 JPEG 의 첫 3바이트(FF D8 FF → "/9j/")만 본다 */
export function isJpegBase64(data: string): boolean {
    return data.startsWith("/9j/") && /^[A-Za-z0-9+/]+={0,2}$/.test(data);
}

/** 한 칸의 길이. 외국 굿즈 이름을 한국어로 옮기면 길어져서 30자에서 50자로 늘렸다(#501). 제품 이름 칸도 50자다 */
const FIELD_LIMIT = 50;

/** 다른 후보의 개수 위. 가장 알맞은 것(`kind`)과 합해 셋이다 */
export const MAX_OTHER_KINDS = 2;

/** 닮은 후보의 개수 위. 가장 알맞은 것(`title`·`character`)과 합해 셋이다 */
export const MAX_ALTERNATIVES = 2;

function cleanField(value: string | undefined): string | undefined {
    const text = tidyContributionText(value ?? "")
        .slice(0, FIELD_LIMIT)
        .trim();
    // 일본어·한자가 섞인 답은 한국 사용자가 읽기 어렵다 — 이름 칸에는 쓰지 않는다
    return text && isKoreanOrEnglish(text) ? text : undefined;
}

/**
 * 원문 — 어느 나라 글자든 받고 길이만 맞춘다. 메모에 그대로 적는 글자라서, 이름 칸처럼 한국 사용자가 읽을 수
 * 있어야 하는 것이 아니다(원문은 기기에만 있고 바코드 공유로 보내지 않는다, #501).
 * 이름 칸과 달리 전각 문장부호(！ 등)를 반각으로 바꾸지 않는다 — 인쇄된 대로 적는다.
 */
function cleanOriginal(value: string | undefined): string | undefined {
    const text = (value ?? "")
        .replace(/\p{Cc}+/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, FIELD_LIMIT)
        // 글자를 자르다 이모지 반쪽이 남았으면 버린다
        .replace(/[\uD800-\uDBFF]$/, "")
        .trim();
    return text || undefined;
}

/**
 * 작품·캐릭터 한 가지를 이름과 원문으로 가른다. 한국어(또는 영어) 이름은 이름 칸에, 원문은 원문 칸에 둔다.
 * 한국어 칸에 다른 나라 글자가 들어 왔으면(AI 가 안내를 어기고 일본어로 적었을 때) 버리지 않고 원문으로 옮긴다 —
 * 예전에는 그 칸을 버려서, AI 가 알아본 것도 "모르겠대요"가 됐다(#501).
 */
function cleanName(value: string | undefined, original: string | undefined): { name?: string; original?: string } {
    const given = cleanField(value);
    const written = cleanOriginal(original);
    if (given) return { name: given, ...(written && written !== given && { original: written }) };
    // 한국어 칸이 비었거나 다른 나라 글자다 — 있는 글은 원문으로 남긴다
    const kept = written ?? cleanOriginal(value);
    return kept ? { original: kept } : {};
}

/**
 * 다른 후보 — 가챠 카테고리 목록에 있는 말만 받는다. 후보까지 제멋대로 지으면 같은 종류가 갈라진다(#378).
 * `kind` 와 같은 것·겹치는 것은 빼고 둘까지만 남긴다. 하나도 없으면 undefined.
 */
function cleanOtherKinds(values: string[] | undefined, kind: string | undefined): string[] | undefined {
    const kept: string[] = [];
    for (const value of values ?? []) {
        const text = cleanField(value);
        if (!text || text === kind || kept.includes(text)) continue;
        if (!(GOODS_CATEGORIES as readonly string[]).includes(text)) continue;
        kept.push(text);
        if (kept.length === MAX_OTHER_KINDS) break;
    }
    return kept.length > 0 ? kept : undefined;
}

const sameWords = (a: string | undefined, b: string | undefined) => (a ?? "").toLowerCase() === (b ?? "").toLowerCase();

/**
 * 닮은 후보 — 이름 칸에 쓸 수 있는 한국어·영어 이름만 받는다. 작품도 캐릭터도 없는 것, 가장 알맞은 것과 같은 것,
 * 서로 겹치는 것은 빼고 둘까지만 남긴다. 하나도 없으면 undefined.
 */
function cleanAlternatives(
    values: GoodsAlternative[] | undefined,
    primary: { title?: string; character?: string },
): GoodsAlternative[] | undefined {
    const kept: GoodsAlternative[] = [];
    const seen = (alt: GoodsAlternative) =>
        [primary, ...kept].some((each) => sameWords(each.title, alt.title) && sameWords(each.character, alt.character));
    for (const each of values ?? []) {
        const title = cleanField(each.title);
        const character = cleanField(each.character);
        const brand = cleanField(each.brand);
        if (!title && !character) continue;
        const alt: GoodsAlternative = {
            ...(title && { title }),
            ...(character && { character }),
            ...(brand && { brand }),
        };
        if (seen(alt)) continue;
        kept.push(alt);
        if (kept.length === MAX_ALTERNATIVES) break;
    }
    return kept.length > 0 ? kept : undefined;
}

function cleanConfidence(value: string | undefined): Confidence | undefined {
    const level = value?.trim().toLowerCase();
    return level === "high" || level === "medium" || level === "low" ? level : undefined;
}

/** 바코드 — 상품 바코드(EAN-8·UPC-A·EAN-13)이고 마지막 검증 숫자가 맞을 때만. 한 자리를 잘못 읽은 값은 버린다 */
function cleanBarcode(value: string | undefined): string | undefined {
    const digits = (value ?? "").replace(/[\s-]/g, "");
    return isValidGtin(digits) ? digits : undefined;
}

/**
 * AI 가 준 답을 다듬는다. 쓸 수 있는 칸이 하나도 없으면 null("모르겠어요").
 * 서버에서 한 번, 받은 앱에서 한 번 쓴다 — 서버가 바뀌어도 앱이 받은 값을 그대로 믿지 않게 한다.
 *
 * 하나라도 알아봤으면 그만큼은 받는다(#501). 예전에는 작품·캐릭터·바코드가 모두 없으면 종류·만든 곳이 맞아도 통째로
 * 버렸고, 한국어가 아닌 글자가 든 칸도 버려서 AI 가 알아봐도 "모르겠대요"가 되는 일이 잦았다.
 */
export function cleanGoodsRecognition(raw: GoodsRecognition): GoodsRecognition | null {
    const { name: title, original: titleOriginal } = cleanName(raw.title, raw.titleOriginal);
    const { name: character, original: characterOriginal } = cleanName(raw.character, raw.characterOriginal);
    const kind = cleanField(raw.kind);
    const otherKinds = cleanOtherKinds(raw.otherKinds, kind);
    const alternatives = cleanAlternatives(raw.alternatives, { title, character });
    const brand = cleanField(raw.brand);
    const barcode = cleanBarcode(raw.barcode);
    // 상태는 '미개봉' 하나만 받는다. 닳은 정도 같은 것은 사진으로 믿을 수 없다
    const status = raw.status?.trim().toUpperCase() === "NEW" ? "NEW" : undefined;
    const identified = Boolean(title || character || titleOriginal || characterOriginal);
    const confidence = identified ? cleanConfidence(raw.confidence) : undefined;
    if (!identified && !kind && !brand && !barcode && !alternatives) return null;
    return {
        ...(title && { title }),
        ...(titleOriginal && { titleOriginal }),
        ...(character && { character }),
        ...(characterOriginal && { characterOriginal }),
        ...(alternatives && { alternatives }),
        ...(confidence && { confidence }),
        ...(kind && { kind }),
        ...(otherKinds && { otherKinds }),
        ...(brand && { brand }),
        ...(barcode && { barcode }),
        ...(status && { status }),
    };
}

/**
 * 물건 이름으로 쓸 한 줄 — "치이카와 하치와레 인형". 앞의 말에 이미 들어 있는 말은 다시 붙이지 않는다.
 * 작품도 캐릭터도 모르면 종류만으로는 이름이 되지 않아 빈 문자열이다("피규어"라는 이름은 쓸모가 없다).
 */
export function suggestedGoodsName(found: Pick<GoodsRecognition, "title" | "character" | "kind">): string {
    if (!found.title && !found.character) return "";
    const parts: string[] = [];
    for (const part of [found.title, found.character, found.kind]) {
        if (part && !parts.some((each) => each.includes(part))) parts.push(part);
    }
    return tidyContributionText(parts.join(" "));
}

/** 이름 칸에 쓸 수 있는 작품·캐릭터를 알아봤는가. 원문만 읽은 것은 아니다 */
export const hasGoodsName = (found: Pick<GoodsRecognition, "title" | "character">): boolean =>
    Boolean(found.title || found.character);

/** 메모에 더할 글 — "작품: 치이카와 / 캐릭터: 하치와레"와, 원문이 있으면 다음 줄에 "원문: ちいかわ / ハチワレ" */
function memoText(
    found: Pick<GoodsRecognition, "title" | "character" | "titleOriginal" | "characterOriginal">,
): string {
    const named = [found.title && `작품: ${found.title}`, found.character && `캐릭터: ${found.character}`]
        .filter(Boolean)
        .join(" / ");
    const original = [found.titleOriginal, found.characterOriginal].filter(Boolean).join(" / ");
    return [named, original && `원문: ${original}`].filter(Boolean).join("\n");
}

/**
 * '혹시 이건가요?'에 나오는 후보 한 가지를 등록 칸에 맞춘 것(#501). 누르면 이름·메모·브랜드가 이것으로 바뀐다.
 * 가장 알맞은 답도 같은 모양으로 후보 목록 맨 앞에 들어가서, 다른 후보를 눌렀다가 되돌릴 수 있다.
 */
export interface GoodsAlternativeFill {
    /** 칩에 적는 말 — "스미스키", "치이카와 · 우사기" */
    label: string;
    name: string;
    memoLine?: string;
    brandName?: string;
}

/**
 * AI 가 알아본 것을 등록 양식의 칸에 맞춘 것(#277, #279, #378).
 * 처음에는 서버의 상품 등록 명세(`POST /api/product`)에 있는 칸만 골랐다(이름·카테고리·브랜드·메모). 2026-12-08 에
 * 사진에서 알 수 있는 칸을 더 채우기로 해서 모델명·바코드·상태가 늘었고, 모델명은 화면에서 숨기면서(#398) 다시 뺐다 —
 * 바코드·상태는 올리기(결정 기록 0012)를 켜면 서버에도 가고(#491), 카테고리는 기기에만 남는다.
 * 작품·캐릭터를 따로 담는 칸은 앱에도 명세에도 없어서 메모에 적는다. 시리즈·종류 이름 칸은 도감에 들어가서 채우지 않는다.
 */
export interface GoodsRegistration {
    /** 이름 — "치이카와 하치와레 인형". 작품도 캐릭터도 모르면 빈 문자열 */
    name: string;
    /** 카테고리 — 굿즈의 종류("인형"). 종류를 모르면 없다 */
    category?: string;
    /** 카테고리의 다른 후보 — 최대 둘. 등록 화면이 'AI 추천' 줄에 보여 준다(#493). 없으면 없다 */
    otherCategories?: string[];
    /** 브랜드 — 만든 곳("반다이"). 모르면 없다 */
    brandName?: string;
    /** 바코드 — 검증 숫자가 맞는 것만. 모르면 없다 */
    barcode?: string;
    /** 상태 — 포장을 뜯지 않았다고 분명할 때만 "NEW"(미개봉). 그 밖에는 없다 */
    status?: "NEW";
    /**
     * 메모에 더할 글 — "작품: 치이카와 / 캐릭터: 하치와레". 원문이 있으면 줄을 바꿔 "원문: ちいかわ / ハチワレ"가 이어진다(#501).
     * 줄바꿈이 든 글이라 `addMemoLine` 으로 한꺼번에 더한다
     */
    memoLine?: string;
    /** 작품·캐릭터를 얼마나 확신하는지 */
    confidence?: Confidence;
    /** 닮은 후보. 가장 알맞은 것이 맨 앞이고, 후보가 없으면 칸이 없다 */
    candidates?: GoodsAlternativeFill[];
}

export function goodsRegistration(found: GoodsRecognition): GoodsRegistration {
    const memoLine = memoText(found);
    const name = suggestedGoodsName(found);
    const confidence = cleanConfidence(found.confidence);
    const label = [found.title, found.character].filter(Boolean).join(" · ") || name;
    const primary: GoodsAlternativeFill | null = name
        ? {
              label,
              name,
              ...(memoLine && { memoLine }),
              ...(found.brand && { brandName: found.brand }),
          }
        : null;

    const candidates: GoodsAlternativeFill[] = primary ? [primary] : [];
    for (const alt of found.alternatives ?? []) {
        // 캐릭터만 다른 후보는 같은 작품으로 본다
        const title = alt.title ?? (alt.character ? found.title : undefined);
        const altName = suggestedGoodsName({ title, character: alt.character, kind: found.kind });
        const altLabel = [title, alt.character].filter(Boolean).join(" · ");
        if (!altName || !altLabel || candidates.some((each) => sameWords(each.label, altLabel))) continue;
        const altMemo = memoText({ title, character: alt.character });
        candidates.push({
            label: altLabel,
            name: altName,
            ...(altMemo && { memoLine: altMemo }),
            ...(alt.brand && { brandName: alt.brand }),
        });
    }

    return {
        name,
        ...(found.kind && { category: found.kind }),
        ...(found.otherKinds?.length && { otherCategories: found.otherKinds }),
        ...(found.brand && { brandName: found.brand }),
        ...(found.barcode && { barcode: found.barcode }),
        ...(found.status === "NEW" && { status: "NEW" as const }),
        ...(memoLine && { memoLine }),
        ...(confidence && { confidence }),
        ...(candidates.length > 1 || (candidates.length === 1 && !primary) ? { candidates } : {}),
    };
}

/** AI 가 본 것을 한 줄로 — "치이카와 · 하치와레 · 인형 · 반다이". 채우기 전에 무엇을 봤는지 알린다. 한국어로 옮기지 못한 것은 원문 */
export function seenLine(found: GoodsRecognition): string {
    return [
        found.title ?? found.titleOriginal,
        found.character ?? found.characterOriginal,
        found.kind,
        found.brand,
        found.barcode && `바코드 ${found.barcode}`,
        found.status === "NEW" && "미개봉",
    ]
        .filter(Boolean)
        .join(" · ");
}
