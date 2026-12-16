"use client";

import { Section, Text } from "@/components/common";
import { oddsOf } from "@/lib/handleTurn/pull";

import { ITEMS } from "./items";

/**
 * 나올 확률(#505) — 무작위로 뽑는 화면의 맨 아래에 늘 보이게 둔다(2026-12-16, 사용자가 정함).
 * 도감의 빈칸 곁에 붙이지 않고(결정 기록 0013), 접어 두지도 않는다 — 무엇이 얼마나 나오는지 숨기지 않는다.
 * 실제로 쓸 때는 확률 표시 같은 규정을 확인해야 한다(확인하지 않았다).
 */
export function OddsPanel({ cost }: { cost: number }) {
    const odds = oddsOf(ITEMS);
    return (
        <Section
            title="나올 확률"
            description={`한 번 뽑을 때마다 아래 ${ITEMS.length}가지 중 하나가 같은 확률로 나와요. 이미 가진 것이 또 나올 수 있어요.`}
        >
            <ul className="grid grid-cols-2 gap-x-5 gap-y-1.5 text-[13px]" aria-label="나올 확률">
                {odds.map((entry) => {
                    const item = ITEMS.find((each) => each.id === entry.id)!;
                    return (
                        <li key={entry.id} className="flex items-start justify-between gap-2">
                            <span className="min-w-0 break-keep">{item.region}</span>
                            <span className="shrink-0 font-sans font-bold tabular-nums">{entry.percent}%</span>
                        </li>
                    );
                })}
            </ul>
            <Text size="xs" tone="muted">
                한 번 뽑는 데 크레딧 {cost}개가 들어요. 뽑을 때마다 따로 정해져서 앞에 나온 것과 상관없어요. 시험용
                예시라 실제 도감의 종류와 값은 정해지는 대로 바뀌어요.
            </Text>
        </Section>
    );
}
