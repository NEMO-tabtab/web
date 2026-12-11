"use client";

import { Skeleton } from "@/components/common";
import { VariantSticker } from "@/components/sticker/VariantSticker";
import type { Product } from "@/lib/db";
import { ownedInSeries } from "@/lib/series";
import type { Series } from "@/lib/shops/schema";

/**
 * 가게 목록의 시리즈 하나를 종류별 스티커 칸으로(#285, 휴대폰 확인 뒤 정한 "제안 B").
 * 가진 종류는 내 스티커, 아직 없는 종류는 옅은 캐릭터 시안. "6종 중 4종"처럼 상태만 적는다 —
 * 더 모으라는 문구나 확률은 붙이지 않는다(결정 기록 0013).
 *
 * `products` 가 undefined 면 기록을 읽는 중이다 — "0종"이 잠깐 보였다가 바뀌지 않게 자리만 잡는다.
 */
export function SeriesStickers({ series, products }: { series: Series; products: readonly Product[] | undefined }) {
    const lineup = series.lineup ?? [];
    if (lineup.length === 0) {
        return <p className="mt-1 text-xs text-ink-soft">종류 목록을 아직 몰라요.</p>;
    }
    if (!products) {
        return <Skeleton className="mt-2 h-16 w-full rounded-nemo" />;
    }

    const { byVariant } = ownedInSeries(products, series);
    return (
        <>
            <p className="mt-1 font-sans text-xs font-bold tabular-nums text-ink-soft">
                {lineup.length}종 중 {byVariant.size}종
            </p>
            <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(3.75rem,1fr))] gap-x-1.5 gap-y-2">
                {lineup.map((variant) => {
                    const productIds = byVariant.get(variant.id) ?? [];
                    const have = productIds.length > 0;
                    return (
                        <li key={variant.id} className="flex min-w-0 flex-col items-center gap-1">
                            <VariantSticker productIds={productIds} seed={`${series.id}:${variant.id}`} faded={!have} />
                            <span
                                className={`line-clamp-2 w-full break-keep text-center text-[11px] leading-tight ${have ? "font-bold" : "text-ink-soft"}`}
                            >
                                {variant.name}
                                <span className="sr-only">{have ? " — 가지고 있어요" : " — 아직 없어요"}</span>
                            </span>
                        </li>
                    );
                })}
            </ul>
        </>
    );
}
