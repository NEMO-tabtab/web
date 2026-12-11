"use client";

import { useCoverPicture } from "@/lib/cutout/useCoverPicture";
import { useCoverImage } from "@/lib/db/hooks";

import { StickerSlot } from "./StickerSlot";

export interface VariantStickerProps {
    /** 이 종류로 등록한 기록들, 최근 것부터. 갖지 못한 종류면 빈 배열 */
    productIds: readonly string[];
    seed: string;
    faded?: boolean;
    className?: string;
}

/**
 * 종류 하나의 스티커 칸. 기록 가운데 그림이 있는 첫 번째의 것을 쓴다 — 가장 최근 기록에 사진이 없어도
 * 예전 기록에 있으면 그것을 보여 준다. 어느 기록에도 그림이 없으면 캐릭터 시안.
 */
export function VariantSticker({ productIds, ...props }: VariantStickerProps) {
    if (productIds.length === 0) return <StickerSlot picture={null} {...props} />;
    return <FromRecords productIds={productIds} {...props} />;
}

function FromRecords({ productIds, ...props }: VariantStickerProps) {
    const [first, ...rest] = productIds;
    // undefined = 읽는 중, null = 이 기록에는 그림이 없다
    const image = useCoverImage(first);
    const picture = useCoverPicture(first);

    if (image === null && rest.length > 0) return <FromRecords productIds={rest} {...props} />;
    return <StickerSlot picture={image === null ? null : picture} {...props} />;
}
