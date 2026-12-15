import { describe, expect, it } from "vitest";

import { GACHA_CATEGORIES, GOODS_CATEGORIES } from "@/lib/ai/goodsRecognition";

import {
    CATEGORY_GROUPS,
    COMMON_CATEGORIES,
    LEGACY_CATEGORIES,
    MAX_RECOMMENDED_CATEGORIES,
    MAX_USED_CATEGORIES,
    OTHER_CATEGORY,
    categoryChips,
    categorySections,
    isPlaceholderCategory,
    recommendedCategories,
    usedCategories,
} from "./categories";

const records = (...categories: string[]) => categories.map((category) => ({ category }));

describe("늘 보이는 카테고리 (#493)", () => {
    it("AI 에게 묻는 가챠 카테고리 목록의 앞쪽이다 — 그 목록은 흔한 순서로 적혀 있다", () => {
        expect(GACHA_CATEGORIES.slice(0, COMMON_CATEGORIES.length)).toEqual([...COMMON_CATEGORIES]);
        expect(new Set(COMMON_CATEGORIES).size).toBe(COMMON_CATEGORIES.length);
    });

    it("'기타'는 목록에 없고, 예전 선택지(전자기기·가구·의류·도서)는 들어 있지 않다", () => {
        expect(COMMON_CATEGORIES).not.toContain(OTHER_CATEGORY);
        for (const legacy of LEGACY_CATEGORIES) expect(COMMON_CATEGORIES).not.toContain(legacy);
        expect(LEGACY_CATEGORIES).toEqual(["전자기기", "가구", "의류", "도서"]);
    });
});

describe("isPlaceholderCategory", () => {
    it("비었거나 '기타'거나 예전 선택지면 처음부터 들어 있던 값이다 — AI 가 바꿔도 된다", () => {
        for (const category of ["", "  ", "기타", " 기타 ", "전자기기", "가구", "의류", "도서"]) {
            expect(isPlaceholderCategory(category)).toBe(true);
        }
    });

    it("그 밖의 값은 직접 고른 것이거나 전에 정한 것이다 — 바꾸지 않는다", () => {
        for (const category of ["피규어", "카드", "프라모델", "스티커"]) {
            expect(isPlaceholderCategory(category)).toBe(false);
        }
    });
});

describe("usedCategories", () => {
    it("전에 쓴 카테고리를 많이 쓴 순서로 돌려주고, 같으면 가나다 순이다", () => {
        const used = usedCategories(records("카드", "미니어처", "카드", "키캡", "미니어처", "카드", "문구"));

        expect(used).toEqual(["카드", "미니어처", "문구", "키캡"]);
    });

    it("늘 보이는 것·'기타'·예전 선택지·빈 값은 뺀다", () => {
        const used = usedCategories(records("피규어", "기타", "전자기기", "도서", "", "  ", "카드"));

        expect(used).toEqual(["카드"]);
    });

    it("앞뒤 공백이 다른 같은 이름은 하나로 센다", () => {
        expect(usedCategories(records("카드", " 카드 ", "카드 "))).toEqual(["카드"]);
    });

    it("선택지가 화면을 차지하지 않게 여섯 개까지만 돌려준다", () => {
        const many = records("가", "나", "다", "라", "마", "바", "사", "아");

        expect(usedCategories(many)).toHaveLength(MAX_USED_CATEGORIES);
        expect(usedCategories(many, 2)).toEqual(["가", "나"]);
    });

    it("기록이 없으면 비어 있다", () => {
        expect(usedCategories([])).toEqual([]);
    });
});

describe("categoryChips", () => {
    it("처음에는 흔한 종류가 먼저 나오고 '기타'가 맨 끝이다", () => {
        const chips = categoryChips(OTHER_CATEGORY);

        expect(chips).toEqual([...COMMON_CATEGORIES, OTHER_CATEGORY]);
        expect(chips.at(-1)).toBe(OTHER_CATEGORY);
    });

    it("전에 쓴 카테고리가 흔한 종류 뒤, '기타' 앞에 붙는다", () => {
        expect(categoryChips("피규어", ["카드", "미니어처"])).toEqual([
            ...COMMON_CATEGORIES,
            "카드",
            "미니어처",
            OTHER_CATEGORY,
        ]);
    });

    it("예전 선택지나 AI 가 정한 종류를 골라 둔 기록을 열면 그것도 칩으로 보인다", () => {
        expect(categoryChips("전자기기")).toEqual([...COMMON_CATEGORIES, "전자기기", OTHER_CATEGORY]);
        expect(categoryChips("프라모델", ["카드"])).toEqual([...COMMON_CATEGORIES, "카드", "프라모델", OTHER_CATEGORY]);
    });

    it("같은 이름은 한 번만 나오고, 빈 값은 칩이 되지 않는다", () => {
        const chips = categoryChips("카드", ["카드", "피규어", "기타", "", "  "]);

        expect(chips).toEqual([...COMMON_CATEGORIES, "카드", OTHER_CATEGORY]);
        expect(new Set(chips).size).toBe(chips.length);
        expect(categoryChips("", [])).toEqual([...COMMON_CATEGORIES, OTHER_CATEGORY]);
    });
});

describe("recommendedCategories", () => {
    it("가장 알맞은 것이 앞이고 다른 후보가 뒤따른다", () => {
        expect(recommendedCategories({ category: "키링", otherCategories: ["인형", "피규어"] })).toEqual([
            "키링",
            "인형",
            "피규어",
        ]);
    });

    it("겹치는 것은 한 번만, 셋까지만 돌려준다", () => {
        expect(recommendedCategories({ category: "키링", otherCategories: ["키링", "인형"] })).toEqual([
            "키링",
            "인형",
        ]);
        expect(MAX_RECOMMENDED_CATEGORIES).toBe(3);
        expect(recommendedCategories({ category: "가", otherCategories: ["나", "다", "라"] })).toEqual([
            "가",
            "나",
            "다",
        ]);
    });

    it("가장 알맞은 것을 모르면 후보만, 둘 다 모르면 빈 목록이다", () => {
        expect(recommendedCategories({ otherCategories: ["인형"] })).toEqual(["인형"]);
        expect(recommendedCategories({})).toEqual([]);
        expect(recommendedCategories({ category: "  ", otherCategories: [] })).toEqual([]);
    });
});

describe("CATEGORY_GROUPS (#501)", () => {
    it("모든 굿즈 종류가 한 묶음에 한 번씩 들어간다 — 종류를 더하고 묶음에 넣지 않으면 여기서 걸린다", () => {
        const all = CATEGORY_GROUPS.flatMap((group) => [...group.categories]);

        expect([...all].sort()).toEqual([...GOODS_CATEGORIES].sort());
        expect(new Set(all).size).toBe(all.length);
    });

    it("묶음의 이름은 겹치지 않고 비어 있지 않다", () => {
        const titles = CATEGORY_GROUPS.map((group) => group.title);

        expect(new Set(titles).size).toBe(titles.length);
        for (const group of CATEGORY_GROUPS) expect(group.categories.length).toBeGreaterThan(0);
    });

    it("기본 칩(흔한 종류)은 모두 어느 묶음에든 있다", () => {
        const all = CATEGORY_GROUPS.flatMap((group) => [...group.categories]) as string[];

        for (const common of COMMON_CATEGORIES) expect(all).toContain(common);
    });
});

describe("categorySections — '전체 보기' 창 (#501)", () => {
    const titles = (sections: { title: string }[]) => sections.map((section) => section.title);

    it("묶음 차례대로 나오고 마지막이 '기타'다", () => {
        const sections = categorySections([]);

        expect(titles(sections)).toEqual([...CATEGORY_GROUPS.map((group) => group.title), "그 밖"]);
        expect(sections.at(-1)?.categories).toEqual([OTHER_CATEGORY]);
    });

    it("전에 쓴 카테고리는 맨 위에 묶음보다 먼저 나온다", () => {
        const sections = categorySections(["프라모델", "카드"]);

        expect(sections[0]).toEqual({ title: "전에 쓴 것", categories: ["프라모델", "카드"] });
        expect(sections).toHaveLength(CATEGORY_GROUPS.length + 2);
    });

    it("지금 고른 값이 어디에도 없으면(예전 선택지·AI 가 정한 종류) '지금 고른 것'을 맨 위에 둔다", () => {
        expect(categorySections([], "전자기기")[0]).toEqual({ title: "지금 고른 것", categories: ["전자기기"] });
        expect(categorySections(["프라모델"], "프라모델")[0].title).toBe("전에 쓴 것");
    });

    it("지금 고른 값이 묶음이나 '기타'에 있으면 따로 두지 않는다", () => {
        for (const current of ["피규어", "포토카드", "기타", "", "  "]) {
            expect(titles(categorySections([], current))).not.toContain("지금 고른 것");
        }
    });
});
