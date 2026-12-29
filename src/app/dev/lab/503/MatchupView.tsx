"use client";

import { useEffect, useRef, useState } from "react";

import { Badge, Button, Card, Checkbox, EmptyState, Text } from "@/components/common";
import { cn } from "@/lib/cn";
import { pickRound, votableFor, type CommunityState, type Round } from "@/lib/community/registry";
import { describeRules, tally, type Side } from "@/lib/community/vote";

import { EntryCard } from "./EntryCard";
import { SimTools } from "./SimTools";
import { STATUS_TEXT } from "./status";

export type VoteInput =
    | { choice: "skip"; proposedSide: Side }
    | { choice: "pick"; pickedSide: Side; proposedSide: Side };

export interface MatchupViewProps {
    state: CommunityState;
    voter: string;
    /** 오류 글을 돌려주면 보여 주고, null 이면 성공이다 */
    onVote: (proposalId: string, vote: VoteInput) => string | null;
    onSimulate: (proposalId: string, lean: "proposed" | "current" | "split") => void;
    /** 견줄 것이 없을 때 눌러 둘러보기로 간다 */
    onBrowse: () => void;
}

const SIDE_TEXT: Record<Side, string> = { left: "왼쪽", right: "오른쪽" };

/**
 * 견주는 창(#503) — 이상형 월드컵 방식. 현재 정보와 고치기 제안을 좌우에 무작위로 놓고, 어느 쪽이 현재인지 알려 주지 않은 채
 * 더 나은 쪽을 고르게 한다. 고른 뒤에야 어느 쪽이 무엇이었는지와 표를 보여 준다.
 * 건너뛰면 아무것도 알려 주지 않고 다음으로 넘어간다 — 건너뛰어서 어느 쪽이 현재인지 엿보는 일을 막는다.
 */
export function MatchupView({ state, voter, onVote, onSimulate, onBrowse }: MatchupViewProps) {
    // 투표하면 상태가 바뀐다 — 그때 대결을 새로 뽑지 않도록, 뽑을 때의 상태만 ref 로 읽는다
    const stateRef = useRef(state);
    stateRef.current = state;

    const [round, setRound] = useState<Round | null>(null);
    const [loaded, setLoaded] = useState(false);
    const [picked, setPicked] = useState<Side | null>(null);
    const [showAll, setShowAll] = useState(false);
    const [next, setNext] = useState(0);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setRound(pickRound(stateRef.current, voter));
        setPicked(null);
        setError(null);
        setLoaded(true);
    }, [voter, next]);

    if (!loaded) return null;

    const remaining = votableFor(state, voter).length;

    if (!round) {
        return (
            <EmptyState
                title="지금 견줄 제안이 없어요"
                description={
                    remaining === 0
                        ? `${voter}님이 투표할 수 있는 고치기 제안이 없어요. 둘러보기에서 고치기 제안을 올리거나, 위에서 다른 사람으로 바꿔 눌러 보세요.`
                        : "다시 눌러 주세요."
                }
                action={
                    <Button variant="outline" size="sm" onClick={onBrowse}>
                        둘러보기로 가기
                    </Button>
                }
            />
        );
    }

    const live = state.proposals.find((proposal) => proposal.id === round.proposal.id);
    const { matchup } = round;
    const changed = new Set(matchup.changed);
    const only = showAll || changed.size === 0 ? null : changed;

    const vote = (side: Side | "skip") => {
        const proposedSide = matchup.proposedSide;
        const failure = onVote(
            round.proposal.id,
            side === "skip" ? { choice: "skip", proposedSide } : { choice: "pick", pickedSide: side, proposedSide },
        );
        if (failure) return setError(failure);
        if (side === "skip") setNext((count) => count + 1);
        else setPicked(side);
    };

    const sideCard = (side: Side) => {
        const isProposed = matchup.proposedSide === side;
        const chosen = picked === side;
        return (
            <Card
                padding="xs"
                role="group"
                aria-label={`${SIDE_TEXT[side]} 정보`}
                className={cn("flex min-w-0 flex-col gap-2", chosen && "bg-sand")}
            >
                <div className="flex items-center justify-between gap-1">
                    <Badge size="sm" variant="neutral">
                        {SIDE_TEXT[side]}
                    </Badge>
                    {picked !== null && (
                        <Badge size="sm" variant={isProposed ? "ink" : "neutral"}>
                            {isProposed ? "변경 신청" : "현재 정보"}
                        </Badge>
                    )}
                </div>
                <EntryCard fields={side === "left" ? matchup.left : matchup.right} changed={changed} only={only} />
                <Button
                    type="button"
                    size="sm"
                    variant={chosen ? "primary" : "secondary"}
                    disabled={picked !== null}
                    onClick={() => vote(side)}
                    className="mt-auto"
                >
                    {SIDE_TEXT[side]}이 더 나아요
                </Button>
            </Card>
        );
    };

    const t = live ? tally(live.votes) : null;
    const chosenProposal = picked !== null && picked === matchup.proposedSide;

    return (
        <div className="space-y-4">
            <div className="space-y-1">
                <Text size="sm" weight="bold" className="break-keep">
                    더 나은 쪽을 눌러 주세요
                </Text>
                <Text size="xs" tone="muted" className="break-keep">
                    어느 쪽이 지금 정보인지는 고른 뒤에 알려 줘요. 견줄 수 있는 제안 {remaining}건 남았어요.{" "}
                    {describeRules(state.rules)}
                </Text>
            </div>

            <Checkbox
                boxed
                label="같은 칸도 모두 보기 (끄면 바뀐 칸만 보여요)"
                checked={showAll}
                onChange={(event) => setShowAll(event.target.checked)}
            />

            <div className="grid grid-cols-2 items-stretch gap-2">
                {sideCard("left")}
                {sideCard("right")}
            </div>

            {error && (
                <Text size="sm" tone="danger" weight="bold" role="alert">
                    {error}
                </Text>
            )}

            {picked === null ? (
                <div className="flex justify-center">
                    <Button type="button" variant="ghost" size="sm" onClick={() => vote("skip")}>
                        잘 모르겠어요 (건너뛰기)
                    </Button>
                </div>
            ) : (
                live &&
                t && (
                    <Card variant="sunken" padding="sm" className="space-y-2.5" role="status">
                        <Text size="sm" weight="bold" className="break-keep">
                            {chosenProposal ? "변경 신청을 골랐어요." : "현재 정보를 골랐어요."}{" "}
                            {SIDE_TEXT[matchup.proposedSide]}이 변경 신청,{" "}
                            {SIDE_TEXT[matchup.proposedSide === "left" ? "right" : "left"]}이 현재 정보였어요.
                        </Text>
                        <Text size="xs" tone="muted" className="break-keep">
                            고치려는 까닭: {live.reason} · 제안한 사람: {live.author}
                        </Text>
                        <Text size="xs" className="break-keep">
                            지금까지 변경 {t.proposed}표 · 현재 {t.current}표 · 건너뜀 {t.skipped}표
                            {live.status === "pending" && ` (정해지려면 ${state.rules.minVotes}표 이상)`}
                        </Text>
                        <Text size="xs" weight="bold" className="break-keep">
                            {STATUS_TEXT[live.status]}
                        </Text>
                        <SimTools proposal={live} rules={state.rules} onSimulate={onSimulate} />
                        <Button type="button" size="sm" onClick={() => setNext((count) => count + 1)}>
                            다음 대결
                        </Button>
                    </Card>
                )
            )}
        </div>
    );
}
