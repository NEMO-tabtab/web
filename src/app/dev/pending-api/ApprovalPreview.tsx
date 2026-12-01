"use client";

import { useState } from "react";

import { Badge, Chip, Text } from "@/components/common";
import { pointFacts, scorePoints } from "@/lib/points/score";

/** 서버가 줄 "심사 통과 수" 자리에 넣어 볼 값. null 은 로그인 전이거나 받지 못한 상태 */
const CHOICES: readonly { label: string; approvals: number | null }[] = [
    { label: "모름 (지금)", approvals: null },
    { label: "0건", approvals: 0 },
    { label: "1건 통과", approvals: 1 },
];

/**
 * 심사 통과 업적 미리보기. 서버 없이, 통과 수만 바꿔 실제 계산 함수(src/lib/points)가 무엇을 내는지 본다.
 * 아무것도 저장하거나 보내지 않는다.
 */
export function ApprovalPreview() {
    const [approvals, setApprovals] = useState<number | null>(null);

    const progress = scorePoints(pointFacts([], { approvals })).achievements.find(
        (each) => each.achievement.id === "first-approval",
    );
    if (!progress) return null;

    const state = progress.done ? "달성" : progress.unknown ? "모름" : "잠김";

    return (
        <div className="space-y-2 rounded-nemo border border-line bg-cream p-3">
            <Text size="xs" tone="muted">
                심사 통과 수를 바꿔 보기
            </Text>
            <div className="flex flex-wrap gap-2">
                {CHOICES.map((choice) => (
                    <Chip
                        key={choice.label}
                        selected={choice.approvals === approvals}
                        aria-pressed={choice.approvals === approvals}
                        onClick={() => setApprovals(choice.approvals)}
                    >
                        {choice.label}
                    </Chip>
                ))}
            </div>
            <div className="flex items-start justify-between gap-3" role="status">
                <div className="min-w-0">
                    <Text size="sm" weight="bold">
                        {progress.achievement.title} · {progress.achievement.points}P
                    </Text>
                    <Text size="xs" tone="muted">
                        {progress.achievement.description}
                    </Text>
                </div>
                <Badge variant={progress.done ? "ink" : "neutral"} className="shrink-0">
                    {state}
                </Badge>
            </div>
        </div>
    );
}
