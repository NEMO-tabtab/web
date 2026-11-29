/**
 * 물건 알아보기(#277, #279) — 오린 물건 그림을 보고 어떤 작품의 어떤 캐릭터인지, 어떤 종류의 굿즈인지,
 * 어디서 만들었는지 알아낸다.
 *
 * 앱(`./client`)과 서버 함수(`src/app/api/ai/goods-recognition/`)가 함께 쓰는 주소와 형식이다.
 * 밖으로 나가는 것은 배경을 지운 물건 그림 한 장뿐이다(결정 기록 0011).
 */

import { z } from "zod";

import { isKoreanOrEnglish, tidyContributionText } from "@/lib/api/barcode";

export const GOODS_RECOGNITION_PATH = "/api/ai/goods-recognition";

/** 보내는 그림의 긴 변(px). 무엇인지 알아보는 데는 이 정도면 충분하고, 작을수록 한도를 덜 쓴다 */
export const GOODS_IMAGE_EDGE = 512;

/** base64 글자 수의 위(약 300KB). 512px JPEG 는 보통 30~80KB 다 */
export const GOODS_IMAGE_MAX_CHARS = 400_000;

export const goodsRecognitionRequestSchema = z.object({
    /** JPEG 의 base64. `data:` 머리말은 붙이지 않는다 */
    image: z.string().min(1).max(GOODS_IMAGE_MAX_CHARS),
});

/** 모르는 칸은 빠진다. 다 모르면 빈 객체다 */
export const goodsRecognitionSchema = z.object({
    /** 작품(애니메이션·만화·게임·캐릭터 브랜드) */
    title: z.string().optional(),
    character: z.string().optional(),
    /** 굿즈의 종류 — 피규어, 인형, 키링… */
    kind: z.string().optional(),
    /** 만든 곳 — 반다이, 팝마트… 그림에서 알 수 있을 때만 */
    brand: z.string().optional(),
});

export type GoodsRecognition = z.infer<typeof goodsRecognitionSchema>;

/** base64 로 적힌 JPEG 인가 — 글자 종류와 JPEG 의 첫 3바이트(FF D8 FF → "/9j/")만 본다 */
export function isJpegBase64(data: string): boolean {
    return data.startsWith("/9j/") && /^[A-Za-z0-9+/]+={0,2}$/.test(data);
}

const FIELD_LIMIT = 30;

function cleanField(value: string | undefined): string | undefined {
    const text = tidyContributionText(value ?? "")
        .slice(0, FIELD_LIMIT)
        .trim();
    // 일본어·한자가 섞인 답은 한국 사용자가 읽기 어렵다 — 그 칸만 버린다
    return text && isKoreanOrEnglish(text) ? text : undefined;
}

/**
 * AI 가 준 답을 다듬는다. 쓸 수 있는 칸이 하나도 없으면 null("모르겠어요").
 * 서버에서 한 번, 받은 앱에서 한 번 쓴다 — 서버가 바뀌어도 앱이 받은 값을 그대로 믿지 않게 한다.
 */
export function cleanGoodsRecognition(raw: GoodsRecognition): GoodsRecognition | null {
    const title = cleanField(raw.title);
    const character = cleanField(raw.character);
    const kind = cleanField(raw.kind);
    const brand = cleanField(raw.brand);
    // 종류나 만든 곳만 알면("피규어") 이름으로 쓸 것이 없다 — 작품이나 캐릭터를 알아야 알아본 것이다
    if (!title && !character) return null;
    return {
        ...(title && { title }),
        ...(character && { character }),
        ...(kind && { kind }),
        ...(brand && { brand }),
    };
}

/** 물건 이름으로 쓸 한 줄 — "치이카와 하치와레 인형". 앞의 말에 이미 들어 있는 말은 다시 붙이지 않는다 */
export function suggestedGoodsName(found: GoodsRecognition): string {
    const parts: string[] = [];
    for (const part of [found.title, found.character, found.kind]) {
        if (part && !parts.some((each) => each.includes(part))) parts.push(part);
    }
    return tidyContributionText(parts.join(" "));
}

/**
 * AI 가 알아본 것을 등록 칸에 맞춘 것(#277, #279). 서버의 상품 등록 명세(`POST /api/product`)에 있는 칸과 짝이 맞게
 * 골랐다 — 이름(productNm), 카테고리(categoryIdx 가 가리키는 categoryNm), 브랜드(brandNm), 메모(content).
 * 작품·캐릭터를 따로 담는 칸은 앱에도 명세에도 없어서 메모 한 줄로 둔다.
 */
export interface GoodsRegistration {
    /** 이름 — "치이카와 하치와레 인형" */
    name: string;
    /** 카테고리 — 굿즈의 종류("인형"). 종류를 모르면 없다 */
    category?: string;
    /** 브랜드 — 만든 곳("반다이"). 모르면 없다 */
    brandName?: string;
    /** 메모에 더할 한 줄 — "작품: 치이카와 / 캐릭터: 하치와레" */
    memoLine?: string;
}

export function goodsRegistration(found: GoodsRecognition): GoodsRegistration {
    const memoLine = [found.title && `작품: ${found.title}`, found.character && `캐릭터: ${found.character}`]
        .filter(Boolean)
        .join(" / ");
    return {
        name: suggestedGoodsName(found),
        ...(found.kind && { category: found.kind }),
        ...(found.brand && { brandName: found.brand }),
        ...(memoLine && { memoLine }),
    };
}

/** AI 가 본 것을 한 줄로 — "치이카와 · 하치와레 · 인형 · 반다이". 채우기 전에 무엇을 봤는지 알린다 */
export function seenLine(found: GoodsRecognition): string {
    return [found.title, found.character, found.kind, found.brand].filter(Boolean).join(" · ");
}
