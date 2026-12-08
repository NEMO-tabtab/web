/**
 * 사진으로 등록 칸 채우기(#279) — 등록 화면에서 사진 한 장으로 AI 에게 물어 등록 칸을 채운다.
 *
 * 밖으로 나가는 것은 스티커 창(#277)과 같다. 기기에서 물건만 오려 낸 그림 한 장이고, 원본 사진은 보내지 않는다.
 * 오리지 못한 사진은 보내지 않는다(결정 기록 0011). 답은 제안이다 — 칸에 넣을 뿐이고 저장은 사용자가 누른다.
 */

import { autoCutout } from "@/lib/cutout/engine";
import { cutoutForAi } from "@/lib/cutout/render";
import type { ProductStatus } from "@/lib/db";
import { addMemoLine } from "@/lib/db/products";

import { hasAiAccess } from "./access";
import { recognizeGoods, type GoodsAnswer } from "./client";
import {
    GOODS_IMAGE_EDGE,
    goodsRegistration,
    seenLine,
    type GoodsRecognition,
    type GoodsRegistration,
} from "./goodsRecognition";

/**
 * found = 알아봄, unknown = AI 도 모름, uncut = 물건만 오려 내지 못해 보내지 않음,
 * failed = 물어보지 못함(오리는 도구를 못 받음·키 없음·한도·오프라인), login = 로그인하지 않아 물어보지 않음(#324)
 */
export type PhotoAnswer =
    | { kind: "found"; found: GoodsRecognition; fill: GoodsRegistration }
    | { kind: "unknown" }
    | { kind: "uncut" }
    | { kind: "failed" }
    | { kind: "login" };

/** 테스트에서 바꿔 끼우는 것 — 오리기와 그림 만들기는 브라우저(캔버스)에서만 돈다 */
export interface PhotoFillDeps {
    cut?: (photo: Blob) => Promise<{ png: Blob } | null>;
    picture?: (photo: Blob, mask: Blob, maxEdge: number) => Promise<Blob | null>;
    recognize?: (image: Blob) => Promise<GoodsAnswer>;
}

/**
 * 사진 한 장을 보고 무엇인지 물어본다. `mask` 는 이미 오려 둔 모양 — 없으면 기기에서 지금 오린다.
 * 오리는 도구를 이 기기에 받은 적이 없으면 처음 한 번 받는다(약 19MB). 부르는 화면이 버튼 옆에 그것을 적는다.
 */
export async function recognizePhoto(photo: Blob, mask?: Blob | null, deps: PhotoFillDeps = {}): Promise<PhotoAnswer> {
    const { cut = autoCutout, picture = cutoutForAi, recognize = recognizeGoods } = deps;

    // 로그인하지 않았으면 오리지도 않는다 — 오리는 도구(약 19MB)를 받게 하지 않으려는 것이다
    if (!hasAiAccess()) return { kind: "login" };

    let image: Blob | null;
    try {
        const shape = mask ?? (await cut(photo))?.png;
        if (!shape) return { kind: "uncut" };
        image = await picture(photo, shape, GOODS_IMAGE_EDGE);
    } catch {
        // 오리는 도구를 받지 못했거나 보낼 그림을 만들지 못했다. 아무것도 보내지 않았다
        return { kind: "failed" };
    }
    if (!image) return { kind: "uncut" };

    const answer = await recognize(image);
    return answer.kind === "found" ? { ...answer, fill: goodsRegistration(answer.found) } : answer;
}

/**
 * AI 가 채울 수 있는 등록 칸. 제품 등록 화면의 입력값과 저장할 기록이 모두 이 모양을 갖는다.
 * 모델명·바코드·상태는 그 칸이 있는 곳에서만 채운다(#378).
 */
export interface RegistrationFields {
    name: string;
    category: string;
    brandName: string;
    memo: string;
    modelName?: string;
    barcode?: string;
    status?: ProductStatus;
}

/** 등록 화면의 상태 칸은 늘 하나가 골라져 있고 처음 값이 '좋음'이다 — 이 값이면 사용자가 고른 적이 없다고 본다 */
const DEFAULT_STATUS: ProductStatus = "GOOD";

export interface FillOptions {
    /** 사용자가 고른 카테고리면 바꾸지 않는다 */
    keepCategory?: boolean;
}

/**
 * 알아본 것으로 등록 칸을 채운다. 사용자가 적은 칸은 건드리지 않는다 — 제품명·브랜드는 비어 있을 때만,
 * 메모는 지우지 않고 끝에 한 줄을 더한다. 카테고리는 빈 칸이 없어서(늘 하나가 골라져 있다) `keepCategory` 로 가린다.
 * `filled` 는 채운 칸의 이름이다 — 화면이 무엇을 채웠는지 알린다.
 */
export function fillRegistration<T extends RegistrationFields>(
    current: T,
    fill: GoodsRegistration,
    { keepCategory = false }: FillOptions = {},
): { next: T; filled: string[] } {
    const patch: Partial<RegistrationFields> = {};
    const filled: string[] = [];

    if (fill.name && !current.name.trim()) {
        patch.name = fill.name;
        filled.push("제품명");
    }
    if (fill.category && !keepCategory && fill.category !== current.category) {
        patch.category = fill.category;
        filled.push("카테고리");
    }
    if (fill.brandName && !current.brandName.trim()) {
        patch.brandName = fill.brandName;
        filled.push("브랜드");
    }
    // 이 칸이 없는 곳(undefined)에는 쓰지 않고, 사용자가 적은 칸은 바꾸지 않는다
    if (fill.modelName && current.modelName !== undefined && !current.modelName.trim()) {
        patch.modelName = fill.modelName;
        filled.push("모델명");
    }
    if (fill.barcode && current.barcode !== undefined && !current.barcode.trim()) {
        patch.barcode = fill.barcode;
        filled.push("바코드");
    }
    if (fill.status && current.status === DEFAULT_STATUS) {
        patch.status = fill.status;
        filled.push("상태");
    }
    if (fill.memoLine) {
        const memo = addMemoLine(current.memo, fill.memoLine);
        if (memo !== current.memo) {
            patch.memo = memo;
            filled.push("메모");
        }
    }

    return { next: { ...current, ...patch }, filled };
}

/** 알아보지 못했을 때 화면에 적는 말 */
export const PHOTO_FILL_MESSAGES = {
    unknown: "AI도 잘 모르겠대요. 직접 적어 주세요.",
    uncut: "사진에서 물건만 오려 내지 못해서 보내지 않았어요. 직접 적어 주세요.",
    failed: "지금은 물어보지 못했어요. 잠시 뒤 다시 해 보세요.",
    login: "로그인하면 AI가 사진을 보고 채워 줘요.",
} as const satisfies Record<Exclude<PhotoAnswer["kind"], "found">, string>;

/** 알아본 뒤 화면에 적는 말 — 무엇을 봤고 어느 칸을 채웠는지 */
export function filledMessage(found: GoodsRecognition, filled: string[]): string {
    const seen = `AI가 본 것: ${seenLine(found)}.`;
    return filled.length > 0
        ? `${seen} ${filled.join(", ")} 칸을 채웠어요. 틀릴 수 있으니 확인해 주세요.`
        : `${seen} 이미 적은 칸은 바꾸지 않았어요.`;
}
