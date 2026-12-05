import Image from "next/image";

import { Icon } from "@/components/common";
import { cn } from "@/lib/cn";

import type { SampleVariant } from "./sample";

/** 칸의 모양. 앨범 칸은 스티커북처럼 점선 칸에 붙이고, 체크무늬 칸은 지금 앱의 시리즈 대표 그림과 같다 */
export type SlotLook = "album" | "checker";

const slotClass: Record<SlotLook, string> = {
    album: "rounded-nemo border-line bg-cream border-2 border-dashed",
    checker: "sticker checker rounded-nemo bg-cream",
};

/** 종류 하나를 칸 하나로. 앱 화면에서는 그림만 대표 기록에서 가져온다 */
export function VariantTile({ variant, look }: { variant: SampleVariant; look: SlotLook }) {
    const { picture } = variant;
    return (
        <li className="flex min-w-0 flex-col items-center gap-1">
            <div
                className={cn(
                    "relative flex aspect-square w-full items-center justify-center overflow-hidden text-ink-soft",
                    slotClass[look],
                )}
            >
                {picture && picture.sticker && (
                    <Image src={picture.url} alt="" fill unoptimized sizes="96px" className="object-contain p-1" />
                )}
                {picture && !picture.sticker && (
                    // 사진은 스티커 종이에 붙인 것처럼 먹선 테두리를 두른다
                    <div
                        className={cn(
                            "relative overflow-hidden",
                            look === "album" ? "sticker absolute inset-1.5 rounded-nemo" : "absolute inset-0",
                        )}
                    >
                        <Image src={picture.url} alt="" fill unoptimized sizes="96px" className="object-cover" />
                    </div>
                )}
                {!picture && <Icon name="box" className="text-2xl text-ink-soft/60" />}
                {variant.count > 1 && (
                    <span className="absolute bottom-0.5 right-0.5 rounded-full bg-ink px-1.5 font-sans text-[11px] font-bold tabular-nums leading-4 text-paper">
                        ×{variant.count}
                    </span>
                )}
            </div>
            <span className="line-clamp-2 w-full break-keep text-center text-[11px] font-bold leading-tight">
                {variant.name}
            </span>
        </li>
    );
}

/** 접은 종류 수를 칸 하나로 보여 준다 */
export function MoreTile({ more }: { more: number }) {
    return (
        <li className="flex min-w-0 flex-col items-center gap-1">
            <div className="flex aspect-square w-full items-center justify-center rounded-nemo border-2 border-dashed border-line bg-paper font-sans text-lg font-bold tabular-nums text-ink-soft">
                +{more}
            </div>
            <span className="w-full text-center text-[11px] font-bold leading-tight text-ink-soft">외 {more}종</span>
        </li>
    );
}
