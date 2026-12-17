import { describe, expect, it, vi } from "vitest";

import { hasAiAccess } from "./access";
import type { GoodsAnswer } from "./client";
import { goodsRegistration } from "./goodsRecognition";
import { PHOTO_FILL_MESSAGES, applyAlternative, filledMessage, fillRegistration, recognizePhoto } from "./photoFill";

// 로그인 확인은 기본으로 통과시킨다. 로그인하지 않은 경우는 아래에서 따로 본다
vi.mock("./access", () => ({ hasAiAccess: vi.fn(() => true) }));

const PHOTO = new Blob(["photo"]);
const MASK = new Blob(["mask"]);
const PICTURE = new Blob(["picture"]);
const FOUND = { title: "치이카와", character: "하치와레", kind: "인형", brand: "반다이" };

const deps = (answer: GoodsAnswer = { kind: "found", found: FOUND }) => ({
    cut: vi.fn(async () => ({ png: MASK })),
    picture: vi.fn(async () => PICTURE as Blob | null),
    recognize: vi.fn(async () => answer),
});

describe("recognizePhoto", () => {
    it("로그인하지 않았으면 오리지도 보내지도 않는다(#324)", async () => {
        vi.mocked(hasAiAccess).mockReturnValueOnce(false);
        const d = deps();

        expect(await recognizePhoto(PHOTO, undefined, d)).toEqual({ kind: "login" });
        expect(d.cut).not.toHaveBeenCalled();
        expect(d.recognize).not.toHaveBeenCalled();
    });

    it("오려 둔 모양이 없으면 기기에서 오리고, 오린 그림만 보낸다", async () => {
        const d = deps();

        const answer = await recognizePhoto(PHOTO, undefined, d);

        expect(d.cut).toHaveBeenCalledWith(PHOTO);
        expect(d.picture).toHaveBeenCalledWith(PHOTO, MASK, 512);
        // 원본 사진이 아니라 오린 그림을 보낸다
        expect(d.recognize).toHaveBeenCalledWith(PICTURE);
        expect(answer).toEqual({
            kind: "found",
            found: FOUND,
            fill: {
                name: "치이카와 하치와레 인형",
                category: "인형",
                brandName: "반다이",
                memoLine: "작품: 치이카와 / 캐릭터: 하치와레",
            },
        });
    });

    it("이미 오려 둔 모양이 있으면 다시 오리지 않는다", async () => {
        const d = deps();
        const stored = new Blob(["stored"]);

        await recognizePhoto(PHOTO, stored, d);

        expect(d.cut).not.toHaveBeenCalled();
        expect(d.picture).toHaveBeenCalledWith(PHOTO, stored, 512);
    });

    it("물건만 오려 내지 못하면 아무것도 보내지 않는다", async () => {
        const noShape = { ...deps(), cut: vi.fn(async () => null) };
        const emptyShape = { ...deps(), picture: vi.fn(async () => null) };

        expect(await recognizePhoto(PHOTO, undefined, noShape)).toEqual({ kind: "uncut" });
        expect(await recognizePhoto(PHOTO, undefined, emptyShape)).toEqual({ kind: "uncut" });
        expect(noShape.recognize).not.toHaveBeenCalled();
        expect(emptyShape.recognize).not.toHaveBeenCalled();
    });

    it("오리는 도구를 받지 못하면 실패로 끝나고 보내지 않는다", async () => {
        const d = {
            ...deps(),
            cut: vi.fn(async () => {
                throw new Error("모델을 받지 못했어요");
            }),
        };

        expect(await recognizePhoto(PHOTO, undefined, d)).toEqual({ kind: "failed" });
        expect(d.recognize).not.toHaveBeenCalled();
    });

    it("AI 가 모르거나 물어보지 못한 것은 그대로 돌려준다", async () => {
        expect(await recognizePhoto(PHOTO, MASK, deps({ kind: "unknown" }))).toEqual({ kind: "unknown" });
        expect(await recognizePhoto(PHOTO, MASK, deps({ kind: "failed" }))).toEqual({ kind: "failed" });
    });
});

describe("fillRegistration", () => {
    const EMPTY = { name: "", category: "전자기기", brandName: "", memo: "", price: "3000" };
    const FILL = {
        name: "치이카와 하치와레 인형",
        category: "인형",
        brandName: "반다이",
        memoLine: "작품: 치이카와 / 캐릭터: 하치와레",
    };

    it("빈 칸을 채우고 무엇을 채웠는지 알린다. 다른 칸은 그대로다", () => {
        expect(fillRegistration(EMPTY, FILL)).toEqual({
            next: {
                name: "치이카와 하치와레 인형",
                category: "인형",
                brandName: "반다이",
                memo: "작품: 치이카와 / 캐릭터: 하치와레",
                price: "3000",
            },
            filled: ["이름", "카테고리", "브랜드", "메모"],
            // 실제로 쓴 값 — 후보를 바꿀 때 지울 것을 안다(#501). 카테고리는 지우지 않는 칸이라 들어 있지 않다
            applied: {
                name: "치이카와 하치와레 인형",
                brandName: "반다이",
                memoLine: "작품: 치이카와 / 캐릭터: 하치와레",
            },
        });
    });

    it("사용자가 적은 이름·브랜드는 바꾸지 않고, 메모는 지우지 않고 한 줄을 더한다", () => {
        const current = { ...EMPTY, name: "언니가 준 하치와레", brandName: "가챠", memo: "생일 선물" };

        const { next, filled } = fillRegistration(current, FILL);

        expect(next.name).toBe("언니가 준 하치와레");
        expect(next.brandName).toBe("가챠");
        expect(next.memo).toBe("생일 선물\n작품: 치이카와 / 캐릭터: 하치와레");
        expect(filled).toEqual(["카테고리", "메모"]);
    });

    it("직접 고른 카테고리는 바꾸지 않는다", () => {
        const { next, filled } = fillRegistration(EMPTY, FILL, { keepCategory: true });

        expect(next.category).toBe("전자기기");
        expect(filled).not.toContain("카테고리");
    });

    it("두 번 채워도 늘지 않는다", () => {
        const once = fillRegistration(EMPTY, FILL).next;

        expect(fillRegistration(once, FILL)).toEqual({ next: once, filled: [], applied: {} });
    });

    it("AI 가 모르는 칸은 건드리지 않는다", () => {
        expect(fillRegistration(EMPTY, { name: "하치와레" })).toEqual({
            next: { ...EMPTY, name: "하치와레" },
            filled: ["이름"],
            applied: { name: "하치와레" },
        });
    });

    it("쓰지 않은 값은 applied 에 없다 — 사용자가 적은 이름·브랜드와, 이미 들어 있는 메모 줄", () => {
        const current = { ...EMPTY, name: "내가 적은 이름", brandName: "내 브랜드", memo: FILL.memoLine };

        expect(fillRegistration(current, FILL).applied).toEqual({});
    });

    it("원문 줄이 붙은 두 줄짜리 메모도 한 번만 더한다 (#501)", () => {
        const fill = { ...FILL, memoLine: "작품: 치이카와 / 캐릭터: 하치와레\n원문: ちいかわ / ハチワレ" };
        const once = fillRegistration(EMPTY, fill).next;

        expect(once.memo).toBe("작품: 치이카와 / 캐릭터: 하치와레\n원문: ちいかわ / ハチワレ");
        expect(fillRegistration(once, fill).next.memo).toBe(once.memo);
    });
});

describe("fillRegistration — 바코드·상태 (#378)", () => {
    const FORM = {
        name: "",
        category: "전자기기",
        brandName: "",
        memo: "",
        barcode: "",
        status: "GOOD" as const,
    };
    const FILL = { name: "하치와레 인형", barcode: "4901234567894", status: "NEW" as const };

    it("비어 있는 바코드를 채우고, 처음 값('좋음')인 상태를 미개봉으로 바꾼다", () => {
        const { next, filled } = fillRegistration(FORM, FILL);

        expect(next).toMatchObject({ barcode: "4901234567894", status: "NEW" });
        expect(filled).toEqual(["이름", "바코드", "상태"]);
    });

    it("사용자가 적은 바코드와, 직접 고른 상태는 바꾸지 않는다", () => {
        const current = { ...FORM, barcode: "123", status: "EXCELLENT" as const };

        const { next, filled } = fillRegistration(current, FILL);

        expect(next).toMatchObject({ barcode: "123", status: "EXCELLENT" });
        expect(filled).toEqual(["이름"]);
    });

    it("이미 저장된 모델명은 건드리지 않는다. AI 는 모델명을 채우지 않는다 (#398)", () => {
        const current = { ...FORM, modelName: "NM-001" };

        const { next } = fillRegistration(current, FILL);

        expect(next.modelName).toBe("NM-001");
    });

    it("그 칸이 없는 곳(이름·카테고리·브랜드·메모만 있는 값)에는 쓰지 않는다", () => {
        const four = { name: "", category: "전자기기", brandName: "", memo: "" };

        const { next, filled } = fillRegistration(four, FILL);

        expect(next).toEqual({ ...four, name: "하치와레 인형" });
        expect(filled).toEqual(["이름"]);
    });

    it("두 번 채워도 늘지 않는다", () => {
        const once = fillRegistration(FORM, FILL).next;

        expect(fillRegistration(once, FILL)).toEqual({ next: once, filled: [], applied: {} });
    });
});

describe("applyAlternative — '혹시 이건가요?' (#501)", () => {
    const SMISKI = goodsRegistration({
        title: "스미스키",
        character: "요가",
        kind: "피규어",
        brand: "드림즈",
        alternatives: [{ title: "미스터 두낫띵", brand: "두낫띵" }],
    });
    const [smiski, donothing] = SMISKI.candidates!;
    const EMPTY = { name: "", category: "기타", brandName: "", memo: "" };

    /** AI 가 채운 상태 — 가장 알맞은 후보(스미스키)가 들어 있다 */
    const filledByAi = () => fillRegistration(EMPTY, SMISKI, {});

    it("다른 후보를 누르면 이름·메모·브랜드가 그 후보로 바뀐다", () => {
        const { next, applied } = filledByAi();

        const switched = applyAlternative(next, donothing, applied);

        expect(switched.next).toEqual({
            name: "미스터 두낫띵 피규어",
            category: "피규어", // AI 가 채운 카테고리 — 후보를 눌러도 그대로다
            brandName: "두낫띵",
            memo: "작품: 미스터 두낫띵",
        });
        expect(switched.applied).toEqual({
            name: "미스터 두낫띵 피규어",
            memoLine: "작품: 미스터 두낫띵",
            brandName: "두낫띵",
        });
    });

    it("앞서 AI 가 더한 메모 줄만 빼고 사용자가 적은 메모는 둔다", () => {
        const { next, applied } = filledByAi();
        const typed = { ...next, memo: `생일에 받았다\n${next.memo}\n서랍 두 번째 칸` };

        const switched = applyAlternative(typed, donothing, applied).next;

        expect(switched.memo).toBe("생일에 받았다\n서랍 두 번째 칸\n작품: 미스터 두낫띵");
    });

    it("눌렀다가 되돌릴 수 있다 — 처음 가장 알맞았던 후보로 다시 바뀐다", () => {
        const first = filledByAi();
        const there = applyAlternative(first.next, donothing, first.applied);

        const back = applyAlternative(there.next, smiski, there.applied);

        expect(back.next).toEqual(first.next);
    });

    it("사용자가 이름을 고쳐 적었어도 눌렀으면 그 후보의 이름으로 바꾼다 — 누른 것이 사용자의 뜻이다", () => {
        const { next, applied } = filledByAi();

        const switched = applyAlternative({ ...next, name: "내가 고친 이름" }, donothing, applied);

        expect(switched.next.name).toBe("미스터 두낫띵 피규어");
    });

    it("사용자가 적은 브랜드는 바꾸지 않는다. AI 가 쓴 브랜드는 후보의 것으로 바꾸고, 후보에 브랜드가 없으면 지운다", () => {
        const { next, applied } = filledByAi();
        const own = applyAlternative({ ...next, brandName: "내 브랜드" }, donothing, applied);
        const noBrand = applyAlternative(next, { ...donothing, brandName: undefined }, applied);

        expect(own.next.brandName).toBe("내 브랜드");
        expect(noBrand.next.brandName).toBe("");
    });

    it("AI 가 아무것도 쓰지 않았어도(이름이 이미 있었다) 후보를 눌러 채울 수 있다", () => {
        const current = { ...EMPTY, name: "내 스미스키", memo: "첫 뽑기" };

        const { next } = applyAlternative(current, smiski, null);

        expect(next).toEqual({
            name: "스미스키 요가 피규어",
            category: "기타",
            brandName: "드림즈",
            memo: "첫 뽑기\n작품: 스미스키 / 캐릭터: 요가",
        });
    });

    it("카테고리는 건드리지 않는다", () => {
        const { next, applied } = filledByAi();

        expect(applyAlternative({ ...next, category: "인형" }, donothing, applied).next.category).toBe("인형");
    });
});

describe("화면에 적는 말", () => {
    it("무엇을 봤고 어느 칸을 채웠는지 적는다", () => {
        expect(filledMessage(FOUND, ["이름", "카테고리"])).toBe(
            "AI가 본 것: 치이카와 · 하치와레 · 인형 · 반다이. 이름, 카테고리 칸을 채웠어요. 틀릴 수 있으니 확인해 주세요.",
        );
        expect(filledMessage({ character: "하치와레" }, [])).toBe(
            "AI가 본 것: 하치와레. 이미 적은 칸은 바꾸지 않았어요.",
        );
    });

    it("이름을 알아보지 못했으면 그렇게 알린다. 원문만 읽었으면 메모에 적었다고 알린다 (#501)", () => {
        expect(filledMessage({ kind: "피규어" }, ["카테고리"])).toBe(
            "AI가 본 것: 피규어. 카테고리 칸을 채웠어요. 틀릴 수 있으니 확인해 주세요. 이름은 알아보지 못했어요.",
        );
        expect(filledMessage({ titleOriginal: "ちいかわ", kind: "인형" }, ["카테고리", "메모"])).toBe(
            "AI가 본 것: ちいかわ · 인형. 카테고리, 메모 칸을 채웠어요. 틀릴 수 있으니 확인해 주세요. 한국어 이름은 알아보지 못했어요. 읽은 원문은 메모에 적었어요.",
        );
    });

    it("확신하지 못하거나 닮은 후보가 있으면 알린다 (#501)", () => {
        const found = { title: "스미스키", confidence: "low", alternatives: [{ title: "미스터 두낫띵" }] };

        expect(filledMessage(found, ["이름"])).toBe(
            "AI가 본 것: 스미스키. 이름 칸을 채웠어요. 틀릴 수 있으니 확인해 주세요. 확신하지 못해요. 아래 '혹시 이건가요?'도 봐 주세요.",
        );
    });

    it("본 것을 한 줄로 적을 수 없으면 확실히 알아본 것이 없다고 적는다", () => {
        expect(filledMessage({ alternatives: [{ title: "스미스키" }] }, [])).toBe(
            "확실히 알아본 것은 없어요. 이미 적은 칸은 바꾸지 않았어요. 이름은 알아보지 못했어요. 아래 '혹시 이건가요?'도 봐 주세요.",
        );
    });

    it("알아보지 못한 까닭마다 말이 있다", () => {
        expect(Object.keys(PHOTO_FILL_MESSAGES).sort()).toEqual(["failed", "login", "uncut", "unknown"]);
    });
});
