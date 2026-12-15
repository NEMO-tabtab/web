"use client";

import { Badge, Button, Card, EmptyState, Text } from "@/components/common";
import { FIELD_LABEL } from "@/lib/community/entry";
import { diffKeys } from "@/lib/community/entry";
import type { CommunityState, Entry, Proposal } from "@/lib/community/registry";
import { tally } from "@/lib/community/vote";

import { EntryCard } from "./EntryCard";
import { SimTools } from "./SimTools";
import { STATUS_TEXT, dayText } from "./status";

export interface BrowsePanelProps {
    state: CommunityState;
    openId: string | null;
    onOpen: (id: string | null) => void;
    /** 이 항목의 고치기 제안 창을 연다 */
    onPropose: (id: string) => void;
    onSimulate: (proposalId: string, lean: "proposed" | "current" | "split") => void;
    onRegister: () => void;
}

function ProposalRow({
    proposal,
    entry,
    state,
    onSimulate,
}: {
    proposal: Proposal;
    entry: Entry;
    state: CommunityState;
    onSimulate: BrowsePanelProps["onSimulate"];
}) {
    const t = tally(proposal.votes);
    // 대기 중인 제안은 지금의 현재 정보와 견주고, 끝난 제안은 그때의 바탕과 견준다
    const base = proposal.status === "pending" ? entry.fields : proposal.base;
    const changed = diffKeys(base, proposal.proposed);
    return (
        <Card variant="sunken" padding="xs" className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
                <Badge size="sm" variant={proposal.status === "pending" ? "ink" : "neutral"}>
                    {proposal.status === "pending"
                        ? "진행 중"
                        : STATUS_TEXT[proposal.status].split(" — ")[0].split("(")[0]}
                </Badge>
                <Text size="xs" tone="muted">
                    {proposal.author} · {dayText(proposal.createdAt)}
                </Text>
            </div>
            <Text size="sm" weight="bold" className="break-keep">
                {proposal.reason}
            </Text>
            <Text size="xs" tone="muted" className="break-keep">
                바뀐 칸: {changed.map((key) => FIELD_LABEL[key]).join(", ") || "없음"}
            </Text>
            <Text size="xs" className="break-keep">
                변경 {t.proposed}표 · 현재 {t.current}표 · 건너뜀 {t.skipped}표
                {proposal.status === "pending" && ` (정해지려면 ${state.rules.minVotes}표 이상)`}
            </Text>
            {proposal.status !== "pending" && (
                <Text size="xs" weight="bold" className="break-keep">
                    {STATUS_TEXT[proposal.status]}
                </Text>
            )}
            <SimTools proposal={proposal} rules={state.rules} onSimulate={onSimulate} />
        </Card>
    );
}

/** 둘러보기 — 등록된 항목과 그 이력·고치기 제안(#503) */
export function BrowsePanel({ state, openId, onOpen, onPropose, onSimulate, onRegister }: BrowsePanelProps) {
    if (state.entries.length === 0) {
        return (
            <EmptyState
                title="아직 등록된 정보가 없어요"
                description="처음으로 시리즈나 캐릭터를 등록해 보세요."
                action={<Button onClick={onRegister}>등록하기</Button>}
            />
        );
    }

    const entries = [...state.entries].sort((a, b) => b.updatedAt - a.updatedAt);

    return (
        <ul className="space-y-3">
            {entries.map((entry) => {
                const open = openId === entry.id;
                const proposals = state.proposals
                    .filter((proposal) => proposal.entryId === entry.id)
                    .sort((a, b) => b.createdAt - a.createdAt);
                const pending = proposals.filter((proposal) => proposal.status === "pending").length;
                const meta = [entry.fields.origin, entry.fields.maker].filter(Boolean).join(" · ");
                return (
                    <li key={entry.id}>
                        <Card padding="sm" className="space-y-3">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0 space-y-1">
                                    <p className="break-keep text-[15px] font-bold leading-snug">{entry.fields.name}</p>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <Badge size="sm">{entry.fields.type}</Badge>
                                        <Badge size="sm" variant="neutral">
                                            {entry.version === 1 ? "초안" : `v${entry.version}`}
                                        </Badge>
                                        {pending > 0 && (
                                            <Badge size="sm" variant="ink">
                                                변경 신청 {pending}건
                                            </Badge>
                                        )}
                                    </div>
                                    {meta && (
                                        <Text size="xs" tone="muted">
                                            {meta}
                                        </Text>
                                    )}
                                </div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    aria-expanded={open}
                                    onClick={() => onOpen(open ? null : entry.id)}
                                >
                                    {open ? "접기" : "자세히"}
                                </Button>
                            </div>

                            {open && (
                                <div className="space-y-4">
                                    <EntryCard fields={entry.fields} />
                                    <Button type="button" size="sm" onClick={() => onPropose(entry.id)}>
                                        이 정보 고치기 제안
                                    </Button>

                                    <div className="space-y-1.5">
                                        <Text size="xs" weight="bold">
                                            바뀐 이력
                                        </Text>
                                        <ol className="space-y-1">
                                            {[...entry.history].reverse().map((revision) => (
                                                <li key={revision.version} className="text-[12px] leading-snug">
                                                    v{revision.version} · {dayText(revision.at)} · {revision.by}
                                                    {revision.proposalId ? " · 제안이 통과해서" : " · 처음 등록"}
                                                </li>
                                            ))}
                                        </ol>
                                    </div>

                                    <div className="space-y-2">
                                        <Text size="xs" weight="bold">
                                            고치기 제안 {proposals.length}건
                                        </Text>
                                        {proposals.length === 0 ? (
                                            <Text size="xs" tone="muted">
                                                아직 없어요. 틀렸거나 더 나은 정보를 알면 올려 주세요.
                                            </Text>
                                        ) : (
                                            proposals.map((proposal) => (
                                                <ProposalRow
                                                    key={proposal.id}
                                                    proposal={proposal}
                                                    entry={entry}
                                                    state={state}
                                                    onSimulate={onSimulate}
                                                />
                                            ))
                                        )}
                                    </div>
                                </div>
                            )}
                        </Card>
                    </li>
                );
            })}
        </ul>
    );
}
