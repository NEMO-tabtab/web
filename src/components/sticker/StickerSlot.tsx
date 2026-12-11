import Image from "next/image";

import { cn } from "@/lib/cn";
import type { CoverPicture } from "@/lib/cutout/useCoverPicture";

import { MockSticker } from "./MockSticker";

export interface StickerSlotProps {
    /** 칸에 담을 그림. `null` 이면 그림이 없어 캐릭터 시안을 놓고, `undefined` 면 아직 읽는 중이라 빈칸 */
    picture: CoverPicture | null | undefined;
    /** 시안을 고르는 열쇠 — 같은 종류는 늘 같은 시안 */
    seed: string;
    /** 아직 갖지 못한 종류 — 시안을 옅게 */
    faded?: boolean;
    className?: string;
}

/**
 * 스티커 한 칸(#285). 스티커북처럼 점선 칸에 누끼 스티커나 사진, 또는 캐릭터 시안을 붙인다. 크기는 부르는 쪽이 정한다.
 * 도감이라 같은 종류를 여러 개 가졌는지는 보여 주지 않는다.
 */
export function StickerSlot({ picture, seed, faded = false, className }: StickerSlotProps) {
    return (
        <div
            className={cn(
                "relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-nemo border-2 border-dashed border-line bg-cream",
                className,
            )}
        >
            {picture?.sticker && (
                <Image src={picture.url} alt="" fill unoptimized sizes="96px" className="object-contain p-1" />
            )}
            {picture && !picture.sticker && (
                // 사진은 스티커 종이에 붙인 것처럼 먹선 테두리를 두른다
                <div className="sticker absolute inset-1.5 overflow-hidden rounded-nemo">
                    <Image src={picture.url} alt="" fill unoptimized sizes="96px" className="object-cover" />
                </div>
            )}
            {picture === null && <MockSticker seed={seed} faded={faded} />}
        </div>
    );
}
