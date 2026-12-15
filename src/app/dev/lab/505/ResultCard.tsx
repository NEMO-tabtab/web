"use client";

import { Badge, Card } from "@/components/common";
import { NemoFace } from "@/components/NemoFace";
import { Nemo } from "@/components/nemo/Nemo";
import { NemoCapsule } from "@/components/nemo/NemoCapsule";
import { RARITIES } from "@/lib/handleTurn/pull";

import { itemOf, type ItemArt } from "./items";

/** 보상 그림 — 앱에 이미 있는 네모와 동글의 그림이다 */
export function ItemArtView({ art, size }: { art: ItemArt; size: number }) {
    return art.kind === "nemo" ? (
        <Nemo pose={art.pose} expression={art.expression} size={size} />
    ) : (
        <NemoCapsule expression={art.expression} size={size} />
    );
}

export type Result =
    /** 크레딧으로 뽑은 것 */
    | { kind: "item"; id: string; isNew: boolean; count: number }
    /** 등록한 뒤의 반응 — 캡슐 속은 방금 등록한 물건이다 */
    | { kind: "register" };

/**
 * 캡슐이 열린 뒤의 결과(#505). 시험용이라 앱의 반응 카드를 그대로 쓰지 않고 같은 모양을 흉내 낸다 —
 * 그 카드는 사용자의 기록을 읽는 부품과 이어져 있어서 시험 화면이 가져오지 않는다(E4).
 * 이미 가진 것은 숫자만 보인다. 중복에 어떤 반응을 줄지는 #506에서 따로 시험한다.
 */
export function ResultCard({ result, kinds, total }: { result: Result; kinds: number; total: number }) {
    if (result.kind === "register") {
        return (
            <Card padding="sm" className="lab505-pop space-y-3" role="status">
                <div className="flex items-center gap-3">
                    <span className="hop shrink-0">
                        <NemoFace size={56} />
                    </span>
                    <div className="min-w-0">
                        <p className="break-keep font-display text-xl leading-snug">새 종류예요!</p>
                        <p className="mt-0.5 text-[13px] font-bold text-ink-soft">방금 등록한 물건이 들어 있었어요.</p>
                    </div>
                </div>
                <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-sm font-bold">예시 시리즈 · 예시 종류</span>
                    <Badge variant="ink" size="sm" className="stamp-in">
                        새 종류
                    </Badge>
                </div>
            </Card>
        );
    }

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
                        <Badge variant="neutral" size="sm">
                            {RARITIES[item.rarity].title}
                        </Badge>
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
