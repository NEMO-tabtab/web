"use client";

import { Badge, Card } from "@/components/common";
import { Nemo } from "@/components/nemo/Nemo";
import { NemoCapsule } from "@/components/nemo/NemoCapsule";

import { itemOf, type ItemArt } from "./items";

/** 도감 그림 — 앱에 이미 있는 네모와 동글의 그림이다 */
export function ItemArtView({ art, size }: { art: ItemArt; size: number }) {
    return art.kind === "nemo" ? (
        <Nemo pose={art.pose} expression={art.expression} size={size} />
    ) : (
        <NemoCapsule expression={art.expression} size={size} />
    );
}

/** 크레딧으로 뽑은 것 */
export interface Result {
    id: string;
    /** 도감에 처음 들어왔는가 */
    isNew: boolean;
    /** 이 카드를 지금까지 몇 장 받았는가 */
    count: number;
}

/**
 * 캡슐이 열린 뒤의 결과(#505). 시험용이라 앱의 반응 카드를 그대로 쓰지 않고 같은 모양을 흉내 낸다 —
 * 그 카드는 사용자의 기록을 읽는 부품과 이어져 있어서 시험 화면이 가져오지 않는다(E4).
 * 이미 가진 것은 숫자만 보인다. 중복에 어떤 반응을 줄지는 #506에서 따로 시험한다.
 */
export function ResultCard({ result, kinds, total }: { result: Result; kinds: number; total: number }) {
    const item = itemOf(result.id);
    if (!item) return null;
    return (
        <Card padding="sm" className="lab505-pop relative space-y-3" role="status">
            <span
                className="lab505-word pointer-events-none absolute left-1/2 top-1 whitespace-nowrap font-display text-base text-ink"
                aria-hidden="true"
            >
                딸깍!
            </span>
            <div className="flex items-center gap-4">
                <span className="shrink-0">
                    <ItemArtView art={item.art} size={112} />
                </span>
                <div className="min-w-0 space-y-1.5">
                    <p className="break-keep font-display text-xl leading-snug">{item.title}</p>
                    <div className="flex flex-wrap items-center gap-2">
                        {result.isNew ? (
                            <Badge variant="ink" size="sm" className="stamp-in">
                                새로 얻었어요
                            </Badge>
                        ) : (
                            <span className="font-sans text-[13px] font-bold tabular-nums text-ink-soft">
                                이미 있어요 ×{result.count}
                            </span>
                        )}
                    </div>
                    <p className="text-[13px] font-bold text-ink-soft">
                        모은 종류 <span className="font-sans tabular-nums">{kinds}</span>/
                        <span className="font-sans tabular-nums">{total}</span>
                    </p>
                </div>
            </div>
        </Card>
    );
}
