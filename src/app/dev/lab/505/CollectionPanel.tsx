"use client";

import { Badge, Section } from "@/components/common";
import { collectedKinds, type Owned } from "@/lib/handleTurn/pull";

import { ITEMS, ITEM_IDS, itemTitle } from "./items";
import { ItemArtView } from "./ResultCard";

/**
 * 네모 도감(#505) — 가챠 기록과 상관없는 우리만의 도감이다. 크레딧으로 뽑아 채우고, 이 기기에만 남는다(서버에 없다).
 * 시·도마다 한 칸이다. 빈칸에는 그 칸의 이름만 옅게 적고, "한 칸 남았어요" 같은 말이나 확률은 붙이지 않는다(결정 기록 0013).
 * 확률은 이 상자 곁이 아니라 화면 맨 아래의 '나올 확률'(OddsPanel)에 늘 보이게 둔다.
 */
export function CollectionPanel({ owned, pulls }: { owned: Owned; pulls: number }) {
    const kinds = collectedKinds(owned, ITEM_IDS);
    const complete = kinds === ITEMS.length;
    return (
        <Section
            title="네모 도감 — 시·도 키링 (시험용)"
            description={`모은 종류 ${kinds}/${ITEMS.length} · 지금까지 ${pulls}번 뽑았어요. 이 기기에만 남아요.`}
        >
            {complete && (
                <Badge variant="ink" size="sm" className="stamp-in self-start">
                    다 모았어요
                </Badge>
            )}
            <ul className="grid grid-cols-4 gap-2" aria-label="네모 도감">
                {ITEMS.map((item) => {
                    const count = owned[item.id] ?? 0;
                    return (
                        <li
                            key={item.id}
                            className={
                                count > 0
                                    ? "sticker relative flex aspect-square items-center justify-center rounded-nemo bg-paper"
                                    : "flex aspect-square items-center justify-center rounded-nemo border-2 border-dashed border-line"
                            }
                            aria-label={
                                count > 0 ? `${itemTitle(item)} ${count}개` : `${item.region} 키링은 아직 없어요`
                            }
                        >
                            {count > 0 ? (
                                <>
                                    <ItemArtView item={item} size={62} />
                                    {count > 1 && (
                                        <span className="absolute right-0.5 top-0.5 rounded-full bg-ink px-1.5 font-sans text-[10px] font-bold tabular-nums leading-4 text-paper">
                                            ×{count}
                                        </span>
                                    )}
                                </>
                            ) : (
                                <span className="font-display text-[13px] text-ink-soft/40" aria-hidden="true">
                                    {item.short}
                                </span>
                            )}
                        </li>
                    );
                })}
            </ul>
        </Section>
    );
}
