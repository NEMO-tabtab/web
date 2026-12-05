import Image from "next/image";

import { Icon } from "@/components/common";

import type { SampleVariant } from "./sample";

/** 지금 앱이 한 시리즈에서 글자 칩으로 보여 주는 종류 수 — 넘치면 "외 n종" */
const SHOWN_CHIPS = 8;

/**
 * 지금 앱의 시리즈 한 장을 흉내 낸 것(SeriesShelves). 대표 그림 하나와 종류 이름 글자 칩만 나온다.
 * 앱의 것은 사용자의 기록을 읽으므로 시험 화면에서는 같은 모양만 따로 그렸다(docs/experiments.md E4).
 */
export function CurrentShelf({ variants }: { variants: SampleVariant[] }) {
    const total = variants.reduce((sum, variant) => sum + variant.count, 0);
    const more = variants.length - SHOWN_CHIPS;
    const cover = variants[0]?.picture;
    return (
        <div className="sticker w-full rounded-nemo bg-paper p-4 text-left text-ink">
            <div className="flex items-center gap-3">
                <div className="sticker checker relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-nemo bg-cream text-ink-soft">
                    {cover ? (
                        <Image
                            src={cover.url}
                            alt=""
                            fill
                            unoptimized
                            sizes="64px"
                            className={cover.sticker ? "object-contain p-1" : "object-cover"}
                        />
                    ) : (
                        <Icon name="box" className="text-2xl" />
                    )}
                </div>
                <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 break-keep font-display text-lg leading-snug">예시 시리즈</p>
                    <p className="mt-1 font-sans text-[13px] font-bold tabular-nums text-ink-soft">
                        모은 종류 {variants.length} · 모두 {total}개
                    </p>
                </div>
                <Icon name="chevron-right" className="shrink-0 text-xl text-ink-soft" />
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
                {variants.slice(0, SHOWN_CHIPS).map((variant) => (
                    <span
                        key={variant.key}
                        className="rounded-full border border-line bg-cream px-2.5 py-0.5 text-[12px] font-bold"
                    >
                        {variant.name}
                        {variant.count > 1 && <span className="font-sans tabular-nums"> ×{variant.count}</span>}
                    </span>
                ))}
                {more > 0 && <span className="px-1 py-0.5 text-[12px] font-bold text-ink-soft">외 {more}종</span>}
            </div>
        </div>
    );
}
