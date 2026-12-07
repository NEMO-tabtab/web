"use client";

import { Chip, Section } from "@/components/common";
import { StatsNotice } from "@/components/stats/StatsNotice";
import { STATS_ENABLED } from "@/lib/stats";
import { writeConsent } from "@/lib/stats/consent";
import { useStatsConsent } from "@/lib/stats/useStatsConsent";

/**
 * 사용 통계를 보낼지 바꾸는 곳(#370, 결정 기록 0016). 끄면 이 기기에서 만든 번호와 쌓아 둔 항목을 지운다.
 * 통계 설정이 꺼져 있으면(지금의 운영) 보이지 않는다.
 */
export function StatsSection() {
    const consent = useStatsConsent();
    if (!STATS_ENABLED) return null;

    return (
        <Section title="사용 통계" titleClassName="scribble">
            <div className="flex flex-wrap gap-2" role="group" aria-label="사용 통계">
                <Chip
                    selected={consent === "granted"}
                    aria-pressed={consent === "granted"}
                    onClick={() => writeConsent("granted")}
                >
                    보내기
                </Chip>
                <Chip
                    selected={consent === "denied"}
                    aria-pressed={consent === "denied"}
                    onClick={() => writeConsent("denied")}
                >
                    보내지 않기
                </Chip>
            </div>
            <StatsNotice />
        </Section>
    );
}
