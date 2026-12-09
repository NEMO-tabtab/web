import { describe, expect, it, vi } from "vitest";

import { hasAiAccess } from "./access";
import type { GoodsAnswer } from "./client";
import { PHOTO_FILL_MESSAGES, filledMessage, fillRegistration, recognizePhoto } from "./photoFill";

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
            filled: ["제품명", "카테고리", "브랜드", "메모"],
        });
    });

    it("사용자가 적은 제품명·브랜드는 바꾸지 않고, 메모는 지우지 않고 한 줄을 더한다", () => {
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

        expect(fillRegistration(once, FILL)).toEqual({ next: once, filled: [] });
    });

    it("AI 가 모르는 칸은 건드리지 않는다", () => {
        expect(fillRegistration(EMPTY, { name: "하치와레" })).toEqual({
            next: { ...EMPTY, name: "하치와레" },
            filled: ["제품명"],
        });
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
        expect(filled).toEqual(["제품명", "바코드", "상태"]);
    });

    it("사용자가 적은 바코드와, 직접 고른 상태는 바꾸지 않는다", () => {
        const current = { ...FORM, barcode: "123", status: "EXCELLENT" as const };

        const { next, filled } = fillRegistration(current, FILL);

        expect(next).toMatchObject({ barcode: "123", status: "EXCELLENT" });
        expect(filled).toEqual(["제품명"]);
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
        expect(filled).toEqual(["제품명"]);
    });

    it("두 번 채워도 늘지 않는다", () => {
        const once = fillRegistration(FORM, FILL).next;

        expect(fillRegistration(once, FILL)).toEqual({ next: once, filled: [] });
    });
});

describe("화면에 적는 말", () => {
    it("무엇을 봤고 어느 칸을 채웠는지 적는다", () => {
        expect(filledMessage(FOUND, ["제품명", "카테고리"])).toBe(
            "AI가 본 것: 치이카와 · 하치와레 · 인형 · 반다이. 제품명, 카테고리 칸을 채웠어요. 틀릴 수 있으니 확인해 주세요.",
        );
        expect(filledMessage({ character: "하치와레" }, [])).toBe(
            "AI가 본 것: 하치와레. 이미 적은 칸은 바꾸지 않았어요.",
        );
    });

    it("알아보지 못한 까닭마다 말이 있다", () => {
        expect(Object.keys(PHOTO_FILL_MESSAGES).sort()).toEqual(["failed", "login", "uncut", "unknown"]);
    });
});
