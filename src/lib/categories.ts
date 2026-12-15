/**
 * 등록 화면의 카테고리 선택지(#493).
 *
 * 처음에는 일반 제품 시절의 다섯 가지(전자기기·가구·의류·도서·기타)였고, AI 가 알아본 종류는 여섯째 칩으로만 붙었다(결정 기록 0011).
 * 2026-12-15 에 사용자가 AI 에게 묻는 목록(`GACHA_CATEGORIES`, #378)에서 가장 흔한 종류로 바꾸고, 사진 AI 가 알려 준 후보로
 * 고칠 수 있게 하라고 했다. 카테고리는 기기에만 저장한다.
 */

import {
    GOODS_CATEGORIES,
    type GachaCategory,
    type GoodsCategory,
    type GoodsRegistration,
} from "@/lib/ai/goodsRecognition";

/**
 * 늘 보이는 카테고리 — AI 에게 묻는 목록의 앞쪽이다. 그 목록은 흔한 순서로 적혀 있다(#378).
 * 목록에 없는 말을 적으면 타입이 알려 준다. 앞 여덟 개 밖의 종류(카드·키캡·미니어처·문구·액세서리·파우치)는
 * AI 추천이나 전에 쓴 카테고리로만 나온다.
 */
export const COMMON_CATEGORIES = [
    "피규어",
    "인형",
    "키링",
    "아크릴 키링",
    "스트랩",
    "아크릴 스탠드",
    "캔뱃지",
    "스티커",
] as const satisfies readonly GachaCategory[];

/**
 * '전체 보기' 창의 묶음(#501). 굿즈 종류가 늘어도 등록 화면의 칩은 길어지지 않고, 나머지는 이 창에서 묶음별로 고른다.
 * 모든 굿즈 종류가 한 묶음에 한 번씩 들어간다 — 시험이 빠진 것과 겹친 것을 알려 준다.
 */
export const CATEGORY_GROUPS: readonly { title: string; categories: readonly GoodsCategory[] }[] = [
    { title: "피규어·인형", categories: ["피규어", "인형", "미니어처"] },
    { title: "키링·스트랩·잡화", categories: ["키링", "아크릴 키링", "스트랩", "액세서리", "파우치"] },
    { title: "아크릴·뱃지·스티커", categories: ["아크릴 스탠드", "캔뱃지", "스티커"] },
    { title: "아이돌 굿즈", categories: ["포토카드", "앨범", "응원봉", "슬로건"] },
    { title: "카드·종이", categories: ["카드", "포스터", "책", "문구"] },
    { title: "생활·의류·취미", categories: ["의류", "쿠션", "컵", "키캡"] },
];

/** 맞는 것이 없을 때. 새 물건에 처음부터 골라져 있는 값이고, 선택지의 맨 끝에 둔다 */
export const OTHER_CATEGORY = "기타";

/** 일반 제품 시절의 선택지. 새로 보여 주지 않는다 — 이미 이 이름으로 쓴 기록에는 그대로 남는다 */
export const LEGACY_CATEGORIES: readonly string[] = ["전자기기", "가구", "의류", "도서"];

/** 전에 쓴 카테고리를 선택지에 더하는 개수의 위. 칩이 화면을 다 차지하지 않게 한다 */
export const MAX_USED_CATEGORIES = 6;

/** AI 가 보여 주는 후보의 위(가장 알맞은 것 하나와 다른 후보 둘) */
export const MAX_RECOMMENDED_CATEGORIES = 3;

const isCommon = (category: string) => (COMMON_CATEGORIES as readonly string[]).includes(category);

/**
 * 비었거나 '기타'거나 예전 선택지인가. 이런 값은 사용자가 골랐다기보다 처음부터 들어 있던 값이라 AI 가 바꿔도 된다.
 * 그 밖의 값(직접 고른 것, 전에 정한 것)은 AI 가 바꾸지 않는다.
 */
export function isPlaceholderCategory(category: string): boolean {
    const text = category.trim();
    return !text || text === OTHER_CATEGORY || LEGACY_CATEGORIES.includes(text);
}

/**
 * 기록에서 쓴 카테고리 — 많이 쓴 순서(같으면 가나다 순). 늘 보이는 것·'기타'·예전 선택지·빈 값은 뺀다.
 * 예전 선택지를 빼는 까닭: '전자기기'는 처음부터 골라져 있던 값이라 쓴 것이 아니라 남은 것이다.
 */
export function usedCategories(products: readonly { category: string }[], max = MAX_USED_CATEGORIES): string[] {
    const counts = new Map<string, number>();
    for (const { category } of products) {
        const text = category.trim();
        if (!text || isCommon(text) || isPlaceholderCategory(text)) continue;
        counts.set(text, (counts.get(text) ?? 0) + 1);
    }
    return [...counts]
        .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b, "ko"))
        .slice(0, max)
        .map(([name]) => name);
}

/**
 * 카테고리 칩의 차례 — 늘 보이는 것, `used`(전에 쓴 것 등), (고른 값이 이 안에 없으면) 고른 값, 그리고 '기타'.
 * 고른 값을 끼워 넣는 까닭: 예전 선택지('전자기기')나 AI 가 알려 준 종류('프라모델')로 저장한 기록을 열어도
 * 무엇이 골라져 있는지 보여야 한다. 같은 이름은 한 번만 나온다.
 */
export function categoryChips(current: string, used: readonly string[] = []): string[] {
    const chips = new Set<string>(COMMON_CATEGORIES);
    for (const each of [...used, current]) {
        const text = each.trim();
        if (text && text !== OTHER_CATEGORY) chips.add(text);
    }
    return [...chips, OTHER_CATEGORY];
}

export interface CategorySection {
    title: string;
    categories: string[];
}

/**
 * '전체 보기' 창의 구역(#501) — (지금 고른 값이 어디에도 없으면) 지금 고른 것, 전에 쓴 것, 묶음별 종류, 마지막에 '기타'.
 * 지금 고른 값을 맨 위에 두는 까닭: 예전 선택지('전자기기')나 AI 가 정한 종류('프라모델')로 저장한 기록을 열어도
 * 무엇이 골라져 있는지 이 창에서 보여야 한다.
 */
export function categorySections(used: readonly string[], current = ""): CategorySection[] {
    const known = new Set<string>([...GOODS_CATEGORIES, OTHER_CATEGORY]);
    const picked = current.trim();
    const sections: CategorySection[] = [];
    if (picked && !known.has(picked) && !used.includes(picked)) {
        sections.push({ title: "지금 고른 것", categories: [picked] });
    }
    if (used.length > 0) sections.push({ title: "전에 쓴 것", categories: [...used] });
    for (const group of CATEGORY_GROUPS) sections.push({ title: group.title, categories: [...group.categories] });
    sections.push({ title: "그 밖", categories: [OTHER_CATEGORY] });
    return sections;
}

/** AI 가 알려 준 카테고리 — 가장 알맞은 것이 앞이고, 겹치는 것은 뺀다. 알려 준 것이 없으면 빈 목록 */
export function recommendedCategories(fill: Pick<GoodsRegistration, "category" | "otherCategories">): string[] {
    const all = [fill.category, ...(fill.otherCategories ?? [])].filter((each): each is string => !!each?.trim());
    return [...new Set(all.map((each) => each.trim()))].slice(0, MAX_RECOMMENDED_CATEGORIES);
}
