"use client";

import { Icon } from "@/components/common";
import { VariantSticker } from "@/components/sticker/VariantSticker";
import { cn } from "@/lib/cn";
import type { SeriesShelf } from "@/lib/series";

/** 한 시리즈에서 보여 줄 칸 수 — 넘치면 마지막 칸이 "외 n종". 휴대폰에서 두 줄이다 */
const SLOTS = 8;

/** 화면 폭에 맞춰 칸 수가 정해진다 — 휴대폰은 한 줄에 4칸 안팎, 넓은 화면은 더 많이 */
const GRID = "grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-x-2 gap-y-3";

function Caption({ children }: { children: React.ReactNode }) {
    return (
        <span className="line-clamp-2 w-full break-keep text-center text-[11px] font-bold leading-tight">
            {children}
        </span>
    );
}

export interface SeriesShelvesProps {
    shelves: SeriesShelf[];
    /** 시리즈를 누르면 그 시리즈의 물건 목록으로 */
    onOpen: (key: string) => void;
}

/**
 * 시리즈별 모아 보기(#201, 도감의 첫 단계) — 시리즈마다 모은 종류를 스티커 한 칸씩으로 보여 준다(#285).
 * 칸은 자동으로 놓인다. 도감이라 같은 종류를 여러 개 가졌는지는 보여 주지 않는다.
 */
export function SeriesShelves({ shelves, onOpen }: SeriesShelvesProps) {
    return (
        <ul className="space-y-3">
            {shelves.map((shelf) => {
                const kinds = shelf.variants.length;
                const folds = kinds > SLOTS;
                const visible = folds ? shelf.variants.slice(0, SLOTS - 1) : shelf.variants;
                const hidden = kinds - visible.length;
                return (
                    <li key={shelf.key}>
                        <button
                            type="button"
                            onClick={() => onOpen(shelf.key)}
                            className={cn(
                                "sticker sticker-press w-full rounded-nemo bg-paper p-4 text-left text-ink",
                                "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink",
                            )}
                        >
                            <div className="flex items-center gap-3">
                                <div className="min-w-0 flex-1">
                                    <p className="line-clamp-2 break-keep font-display text-lg leading-snug">
                                        {shelf.name}
                                    </p>
                                    <p className="mt-1 font-sans text-[13px] font-bold tabular-nums text-ink-soft">
                                        {kinds > 0 ? `모은 종류 ${kinds}` : `물건 ${shelf.total}개`}
                                    </p>
                                </div>
                                <Icon name="chevron-right" className="shrink-0 text-xl text-ink-soft" />
                            </div>

                            <div className={cn("mt-3", GRID)}>
                                {visible.map((variant) => (
                                    <div key={variant.key} className="flex min-w-0 flex-col items-center gap-1">
                                        <VariantSticker
                                            productIds={variant.productIds}
                                            seed={`${shelf.key}:${variant.key}`}
                                        />
                                        <Caption>{variant.name}</Caption>
                                    </div>
                                ))}
                                {folds && (
                                    <div className="flex min-w-0 flex-col items-center gap-1">
                                        <div className="flex aspect-square w-full items-center justify-center rounded-nemo border-2 border-dashed border-line bg-paper font-sans text-lg font-bold tabular-nums text-ink-soft">
                                            +{hidden}
                                        </div>
                                        <Caption>외 {hidden}종</Caption>
                                    </div>
                                )}
                                {/* 종류를 하나도 안 적은 시리즈도 무엇인지 보이게, 가장 최근 물건을 한 칸 놓는다 */}
                                {kinds === 0 && (
                                    <div className="flex min-w-0 flex-col items-center gap-1">
                                        <VariantSticker productIds={[shelf.coverProductId]} seed={shelf.key} />
                                        <Caption>종류 안 적음</Caption>
                                    </div>
                                )}
                            </div>

                            {kinds > 0 && shelf.unknown > 0 && (
                                <p className="mt-3 text-xs font-bold text-ink-soft">
                                    종류를 안 적은 물건 <span className="font-sans tabular-nums">{shelf.unknown}</span>
                                    개
                                </p>
                            )}
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}
