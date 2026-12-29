"use client";

import { useEffect, useState } from "react";

import { Button, Card, Chip, Input, LoadingState, PageHeader, PageShell, Section, Text } from "@/components/common";
import { Tabs } from "@/components/common/Tabs";
import { EMPTY_FIELDS, type EntryFields } from "@/lib/community/entry";
import {
    castVote,
    emptyState,
    nowOf,
    registerEntry,
    settle,
    simulateVotes,
    submitProposal,
    votableFor,
    withRules,
    withSkew,
    type CommunityState,
} from "@/lib/community/registry";
import { LAB_VOTERS, seedState } from "@/lib/community/sample";
import { clearState, loadState, saveState } from "@/lib/community/storage";
import { describeRules, normalizeRules, type VoteRules } from "@/lib/community/vote";

import { BrowsePanel } from "./BrowsePanel";
import { EntryForm } from "./EntryForm";
import { MatchupView, type VoteInput } from "./MatchupView";

type TabId = "browse" | "register" | "compare";

/** 숫자 칸 — 다 지우고 다시 적을 수 있게 글로 들고 있다가 손을 뗄 때 값으로 바꾼다 */
function NumberField({ label, value, onCommit }: { label: string; value: number; onCommit: (value: number) => void }) {
    const [text, setText] = useState(String(value));
    useEffect(() => setText(String(value)), [value]);
    const commit = () => {
        const number = Number(text);
        if (text.trim() === "" || !Number.isFinite(number)) return setText(String(value));
        onCommit(number);
    };
    return (
        <Input
            label={label}
            inputMode="numeric"
            className="font-sans tabular-nums"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => event.key === "Enter" && commit()}
        />
    );
}

/**
 * 함께 만드는 굿즈 정보의 시험 화면(#503) — 서버 없이 이 기기에서만 돈다.
 * 등록 → 고치기 제안 → 좌우로 견주어 고르기(이상형 월드컵 방식) → 판정을 끝까지 눌러 볼 수 있다.
 * 쓴 것은 이 기기의 시험용 저장소에만 남고(E4), 아무 데도 보내지 않는다.
 */
export default function CommunityLab() {
    const [state, setState] = useState<CommunityState | null>(null);
    const [tab, setTab] = useState<TabId>("compare");
    const [voter, setVoter] = useState<string>(LAB_VOTERS[0]);
    const [openId, setOpenId] = useState<string | null>(null);
    /** 고치기 제안 창을 열어 둔 항목 */
    const [proposing, setProposing] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    /** 예시로 되돌리거나 모두 지울 때 올린다 — 견주는 창이 옛 대결을 붙들고 있지 않게 새로 연다 */
    const [epoch, setEpoch] = useState(0);

    // 저장된 것을 읽어 온다. 없거나 모양이 틀리면 처음 예시로 시작한다
    useEffect(() => {
        const loaded = loadState(window.localStorage);
        const start = loaded ?? seedState(Date.now());
        setState(settle(start, nowOf(start, Date.now())));
    }, []);

    useEffect(() => {
        if (state) saveState(window.localStorage, state);
    }, [state]);

    if (!state) {
        return (
            <PageShell>
                <LoadingState label="시험 자료를 여는 중…" />
            </PageShell>
        );
    }

    const at = () => nowOf(state, Date.now());
    const waiting = votableFor(state, voter).length;

    const goto = (next: TabId) => {
        setTab(next);
        setProposing(null);
        setNotice(null);
    };

    const register = (fields: EntryFields) => {
        const result = registerEntry(state, fields, voter, at());
        if (!result.ok) return result.error;
        setState(result.state);
        setNotice("등록했어요. 초안으로 쓰여요. 고치고 싶은 사람은 고치기 제안을 올릴 수 있어요.");
        setTab("browse");
        setOpenId(result.entry.id);
        return null;
    };

    const propose = (entryId: string) => (fields: EntryFields, reason: string) => {
        const result = submitProposal(state, entryId, fields, reason, voter, at());
        if (!result.ok) return result.error;
        setState(result.state);
        setNotice("견주기에 올렸어요. 다른 사람들이 투표하면 정해져요. 위에서 다른 사람으로 바꿔 투표해 볼 수 있어요.");
        setProposing(null);
        setTab("browse");
        setOpenId(entryId);
        return null;
    };

    const vote = (proposalId: string, input: VoteInput) => {
        const result = castVote(state, proposalId, voter, input, at());
        if (!result.ok) return result.error;
        setState(result.state);
        return null;
    };

    const simulate = (proposalId: string, lean: "proposed" | "current" | "split") =>
        setState(simulateVotes(state, proposalId, lean, state.rules.minVotes, at()));

    const changeRules = (change: Partial<VoteRules>) =>
        setState(withRules(state, normalizeRules({ ...state.rules, ...change }), at()));

    const proposingEntry = proposing ? state.entries.find((entry) => entry.id === proposing) : undefined;

    return (
        <PageShell className="space-y-6">
            <PageHeader
                title="시험: 함께 만드는 굿즈 정보"
                description="서버 없이 이 휴대폰에서만 도는 시험이에요. 적은 것은 이 기기에만 남고 아무 데도 보내지 않아요. 사진은 받지 않아요(이용 권리를 확인할 수 없어요)."
                backHref="/dev/lab"
            />

            <div className="space-y-2">
                <Text size="xs" weight="bold">
                    지금 누르는 사람
                </Text>
                <div className="flex flex-wrap gap-2" role="group" aria-label="시험에서 누르는 사람">
                    {LAB_VOTERS.map((name) => (
                        <Chip
                            key={name}
                            selected={voter === name}
                            aria-pressed={voter === name}
                            onClick={() => setVoter(name)}
                        >
                            {name}
                        </Chip>
                    ))}
                </div>
                <Text size="xs" tone="muted" className="break-keep">
                    여러 사람이 쓰는 것처럼 사람을 바꿔 가며 눌러 보세요. 자기가 올린 제안에는 투표할 수 없어요.
                </Text>
            </div>

            <Tabs<TabId>
                aria-label="시험 화면의 구역"
                items={[
                    { value: "compare", label: `견주기${waiting > 0 ? ` ${waiting}` : ""}` },
                    { value: "browse", label: "둘러보기" },
                    { value: "register", label: "등록하기" },
                ]}
                value={tab}
                onChange={goto}
            />

            {notice && (
                <Text size="sm" weight="bold" role="status" className="break-keep">
                    {notice}
                </Text>
            )}

            {proposingEntry ? (
                <Section
                    title={`'${proposingEntry.fields.name}' 고치기 제안`}
                    description="고친 칸만 바꾸고, 왜 고치는지 한 줄을 적어 주세요."
                >
                    <EntryForm
                        key={`${proposingEntry.id}-${proposingEntry.version}`}
                        mode="propose"
                        initial={proposingEntry.fields}
                        onSubmit={propose(proposingEntry.id)}
                        onCancel={() => setProposing(null)}
                    />
                </Section>
            ) : tab === "compare" ? (
                <MatchupView
                    key={epoch}
                    state={state}
                    voter={voter}
                    onVote={vote}
                    onSimulate={simulate}
                    onBrowse={() => goto("browse")}
                />
            ) : tab === "browse" ? (
                <BrowsePanel
                    state={state}
                    openId={openId}
                    onOpen={setOpenId}
                    onPropose={(id) => {
                        setNotice(null);
                        setProposing(id);
                    }}
                    onSimulate={simulate}
                    onRegister={() => goto("register")}
                />
            ) : (
                <Section
                    title="새 정보 등록"
                    description="누구나 시리즈나 캐릭터의 초안을 등록할 수 있어요. 등록하면 바로 초안으로 쓰여요."
                >
                    <EntryForm
                        key={`register-${state.entries.length}`}
                        mode="register"
                        initial={EMPTY_FIELDS}
                        existing={state.entries}
                        onOpenSimilar={(id) => {
                            setTab("browse");
                            setOpenId(id);
                            setNotice("이미 있는 정보예요. '이 정보 고치기 제안'으로 더 나은 정보를 올려 주세요.");
                        }}
                        onSubmit={register}
                    />
                </Section>
            )}

            <Section title="시험용 도구" description={describeRules(state.rules)}>
                <Card padding="sm" className="space-y-4">
                    <div className="grid grid-cols-3 gap-2">
                        <NumberField
                            label="최소 표"
                            value={state.rules.minVotes}
                            onCommit={(value) => changeRules({ minVotes: value })}
                        />
                        <NumberField
                            label="이길 비율(%)"
                            value={Math.round(state.rules.passRatio * 100)}
                            onCommit={(value) => changeRules({ passRatio: value / 100 })}
                        />
                        <NumberField
                            label="기간(일)"
                            value={state.rules.days}
                            onCommit={(value) => changeRules({ days: value })}
                        />
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setState(withSkew(state, state.skewDays + state.rules.days, at()))}
                        >
                            기간 끝내기 (+{state.rules.days}일)
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                                const fresh = seedState(Date.now());
                                setState(fresh);
                                setEpoch((count) => count + 1);
                                setOpenId(null);
                                setNotice("처음 예시로 되돌렸어요.");
                            }}
                        >
                            처음 예시로 되돌리기
                        </Button>
                        <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            onClick={() => {
                                clearState(window.localStorage);
                                setState(emptyState());
                                setEpoch((count) => count + 1);
                                setOpenId(null);
                                setNotice("이 시험에서 쓴 것을 모두 지웠어요.");
                            }}
                        >
                            모두 지우기
                        </Button>
                    </div>
                    {state.skewDays > 0 && (
                        <Text size="xs" tone="muted">
                            시험용 시계가 {state.skewDays}일 앞서 있어요. 되돌리기를 누르면 0일로 돌아가요.
                        </Text>
                    )}
                </Card>
            </Section>
        </PageShell>
    );
}
