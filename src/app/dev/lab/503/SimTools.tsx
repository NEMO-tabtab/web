"use client";

import { Button, Text } from "@/components/common";
import type { Proposal } from "@/lib/community/registry";
import type { VoteRules } from "@/lib/community/vote";

export interface SimToolsProps {
    proposal: Proposal;
    rules: VoteRules;
    onSimulate: (proposalId: string, lean: "proposed" | "current" | "split") => void;
}

/**
 * 시험용 — 여러 사람이 투표한 것처럼 표를 채운다. 혼자서도 통과·반려가 어떻게 나는지 볼 수 있다.
 * 진행 중인 제안에만 보인다. 실제로는 이 도구가 없다.
 */
export function SimTools({ proposal, rules, onSimulate }: SimToolsProps) {
    if (proposal.status !== "pending") return null;
    return (
        <div className="space-y-1.5" role="group" aria-label="시험용 투표 도구">
            <Text size="xs" tone="muted">
                시험용: 다른 사람 {rules.minVotes}명이 투표한 것으로 채워 봐요.
            </Text>
            <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => onSimulate(proposal.id, "proposed")}>
                    변경 쪽으로 몰기
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => onSimulate(proposal.id, "current")}>
                    현재 쪽으로 몰기
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => onSimulate(proposal.id, "split")}>
                    반반으로 채우기
                </Button>
            </div>
        </div>
    );
}
