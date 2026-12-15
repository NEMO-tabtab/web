"use client";

import { Badge, Section, Text } from "@/components/common";
import { RARITIES, collectedKinds, oddsOf, type Owned } from "@/lib/handleTurn/pull";

import { ITEMS, ITEM_IDS } from "./items";
import { ItemArtView } from "./ResultCard";

/**
 * 모은 것과 확률(#505) — 빈칸은 비워 두고 "3/8"만 적는다(결정 기록 0013: 빈칸 곁에 "한 칸 남았어요" 같은 말을 붙이지 않는다).
 * 확률은 늘 보이게 둔다. 뽑기에서 무엇이 얼마나 나오는지 숨기지 않는 것을 기본으로 한다.
 * 실제로 쓸 때는 확률 표시와 환불 같은 규정을 확인해야 한다(확인하지 않았다).
 */
export function CollectionPanel({ owned, pulls }: { owned: Owned; pulls: number }) {
    const kinds = collectedKinds(owned, ITEM_IDS);
    const odds = oddsOf(ITEMS);
    return (
        <Section
            title="모은 카드 (시험용 예시)"
            description={`모은 종류 ${kinds}/${ITEMS.length} · 지금까지 ${pulls}번 뽑았어요. 이 기기에만 남아요.`}
        >
            <ul className="grid grid-cols-4 gap-2" aria-label="모은 카드">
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
                            aria-label={count > 0 ? `${item.title} ${count}개` : "아직 없어요"}
                        >
                            {count > 0 && (
                                <>
                                    <ItemArtView art={item.art} size={48} />
                                    {count > 1 && (
                                        <span className="absolute right-0.5 top-0.5 rounded-full bg-ink px-1.5 font-sans text-[10px] font-bold tabular-nums leading-4 text-paper">
                                            ×{count}
                                        </span>
                                    )}
                                </>
                            )}
                        </li>
                    );
                })}
            </ul>

            <details className="rounded-xl border border-line bg-cream px-4 py-3 text-sm">
                <summary className="cursor-pointer font-bold">나올 확률 보기 (시험용 값)</summary>
                <ul className="mt-2 space-y-1">
                    {odds.map((entry) => {
                        const item = ITEMS.find((each) => each.id === entry.id)!;
                        return (
                            <li key={entry.id} className="flex items-center justify-between gap-3">
                                <span className="min-w-0 truncate">
                                    {item.title}{" "}
                                    <Badge variant="neutral" size="sm">
                                        {RARITIES[item.rarity].title}
                                    </Badge>
                                </span>
                                <span className="shrink-0 font-sans font-bold tabular-nums">{entry.percent}%</span>
                            </li>
                        );
                    })}
                </ul>
                <Text size="xs" tone="muted" className="mt-2">
                    진짜 보상과 확률은 정해지지 않았어요. 합은 100%이고, 뽑을 때마다 따로 정해져요(앞에 나온 것과
                    상관없어요).
                </Text>
            </details>
        </Section>
    );
}
