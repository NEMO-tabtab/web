"use client";

import { Badge, Button, Card, Icon } from "@/components/common";
import { NemoFace } from "@/components/NemoFace";
import { cn } from "@/lib/cn";

import { COPY, PULL_COST, deltaText, earnLine, profileBalance, pullGate, type CreditState } from "./credits";

/*
 * 앱 화면을 흉내 낸 조각들(#572). 진짜 마이(`src/app/(user)/user-info`)와 반응 카드(`PullResultCard`)를 보고 모양만 따랐다 —
 * 그 파일들은 기록 저장소와 로그인 정보를 읽으므로 가져오지 않는다(docs/experiments.md E4).
 * 캐릭터는 흉내 낸 화면마다 한 번만 세운다(U8).
 */

/** 흉내 낸 화면 하나를 두르는 틀. 위의 이름표로 어느 화면인지 알린다 */
export function MockFrame({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="rounded-nemo border-2 border-dashed border-line p-3">
            <p className="mb-2 text-xs font-bold text-ink-soft">{label}</p>
            {children}
        </div>
    );
}

/** 마이의 프로필 카드. 로그인했으면 맨 아래에 "크레딧 n" 줄이 붙고, 누르면 크레딧 화면이 열린다 */
export function ProfileCardMock({ state, onOpenCredits }: { state: CreditState; onOpenCredits: () => void }) {
    const balance = profileBalance(state);

    return (
        <section className="sticker overflow-hidden rounded-nemo bg-paper">
            <div className="flex items-center gap-3 px-4 py-4">
                <div className="shrink-0">
                    <NemoFace size={60} />
                </div>
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <p className="truncate font-display text-lg leading-tight">
                            {state.loggedIn ? "네모수집가" : "게스트"}
                        </p>
                        <Badge size="sm">{state.loggedIn ? "로그인됨" : "로그인 전"}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-soft">
                        {state.loggedIn
                            ? "기록한 물건은 아직 이 기기에만 저장돼요. 계정에 올리는 기능은 준비 중이에요."
                            : "기록한 물건은 이 기기에만 저장돼요."}
                    </p>
                </div>
            </div>

            {balance !== null && (
                <button
                    type="button"
                    onClick={onOpenCredits}
                    aria-label={`크레딧 ${balance}개, 받은 것과 쓴 것 보기`}
                    className="sticker-press flex min-h-11 w-full items-center justify-between gap-3 border-t-2 border-ink px-4 py-3 text-left"
                >
                    <span className="text-sm font-bold">{COPY.profileRow}</span>
                    <span className="flex items-center gap-1">
                        <span className="font-sans text-base font-bold tabular-nums">{balance}</span>
                        <Icon name="chevron-right" className="text-lg text-ink-soft" />
                    </span>
                </button>
            )}
        </section>
    );
}

/** 프로필 카드의 크레딧 줄을 누르면 열리는 크레딧 화면 */
export function CreditScreenMock({
    state,
    onBack,
    onEnterDex,
}: {
    state: CreditState;
    onBack: () => void;
    onEnterDex: () => void;
}) {
    return (
        <div className="space-y-5">
            <div className="flex items-center gap-3">
                <button
                    type="button"
                    onClick={onBack}
                    aria-label="마이로 돌아가기"
                    className="sticker sticker-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-paper text-ink"
                >
                    <Icon name="arrow-left" className="text-xl" />
                </button>
                <h3 className="font-display text-2xl">{COPY.creditScreenTitle}</h3>
            </div>

            <div className="sticker rounded-nemo bg-paper px-4 py-4">
                <p className="text-xs font-bold text-ink-soft">{COPY.balanceLabel}</p>
                <p className="mt-1 font-sans text-4xl font-bold tabular-nums leading-none">{state.balance}</p>
            </div>

            <button
                type="button"
                onClick={onEnterDex}
                className="sticker sticker-press flex min-h-11 w-full items-center justify-between gap-3 rounded-nemo bg-paper px-4 py-3 text-left"
            >
                <span className="min-w-0">
                    <span className="block text-sm font-bold">{COPY.dexEntrance}</span>
                    <span className="block text-xs text-ink-soft">{COPY.dexEntranceHint}</span>
                </span>
                <Icon name="chevron-right" className="text-lg text-ink-soft" />
            </button>

            <div className="space-y-2">
                <h4 className="text-sm font-bold">{COPY.historyTitle}</h4>
                {state.history.length === 0 ? (
                    <p className="text-sm text-ink-soft">{COPY.historyEmpty}</p>
                ) : (
                    <ul className="sticker overflow-hidden rounded-nemo bg-paper">
                        {state.history.map((entry, index) => (
                            <li
                                key={entry.id}
                                className={cn(
                                    "flex items-center justify-between gap-3 px-4 py-2.5",
                                    index > 0 && "border-t border-stone",
                                )}
                            >
                                <span className="min-w-0">
                                    <span className="block truncate text-sm font-bold">{entry.label}</span>
                                    <span className="block text-xs text-ink-soft">{entry.when}</span>
                                </span>
                                <span
                                    className={cn(
                                        "shrink-0 font-sans text-sm font-bold tabular-nums",
                                        entry.delta < 0 && "text-ink-soft",
                                    )}
                                >
                                    {deltaText(entry.delta)}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* 받는 법은 맨 아래에 사실로만 적는다 — 확률을 맨 아래에 두는 것과 같은 자리(0018) */}
            <div className="border-t border-stone pt-3">
                <p className="text-xs font-bold text-ink-soft">{COPY.rulesTitle}</p>
                <p className="mt-1 text-xs text-ink-soft">{COPY.rules}</p>
            </div>
        </div>
    );
}

export interface SavedReaction {
    seq: number;
    /** 방금 기록한 가챠 */
    names: string[];
    /** 이 화면에서 지금까지 기록한 수 */
    total: number;
    /** 이번에 받은 크레딧. 0이면 줄이 없다 */
    granted: number;
}

/** 저장 뒤 반응 카드. 크레딧을 받았을 때만 한 줄이 붙는다 */
export function ReactionCardMock({ reaction }: { reaction: SavedReaction }) {
    const line = earnLine(reaction.granted);
    const count = reaction.names.length;

    return (
        <Card padding="sm" className="space-y-4" role="status">
            <div className="flex items-center gap-3">
                <span className="hop shrink-0">
                    <NemoFace size={56} />
                </span>
                <div className="min-w-0">
                    <p className="break-keep font-display text-xl leading-snug">새로운 종류 {count}개를 모았어요!</p>
                    <p className="mt-0.5 text-xs font-bold text-ink-soft">
                        지금까지 <span className="font-sans tabular-nums">{reaction.total}</span>개 기록했어요.
                    </p>
                </div>
            </div>

            {line && (
                <p
                    className="lab572-rise flex items-center gap-2 text-sm font-bold"
                    // 네모가 한 번 뛰고 난 뒤에 올라온다
                    style={{ animationDelay: "320ms" }}
                >
                    <span className="sticker rounded-full bg-paper px-2 py-0.5 font-sans tabular-nums">
                        +{reaction.granted}
                    </span>
                    {line}
                </p>
            )}

            <ul className="space-y-1.5">
                {reaction.names.map((name, index) => (
                    <li key={index} className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate text-sm font-bold">{name}</span>
                        <Badge variant="ink" size="sm" className="stamp-in">
                            새 종류
                        </Badge>
                    </li>
                ))}
            </ul>
        </Card>
    );
}

/** 네모 도감 뽑기 화면의 맨 위와 뽑기 단추. 기계는 #505 시험 화면의 것이라 자리만 둔다 */
export function PullScreenMock({
    state,
    lastPull,
    onPull,
}: {
    state: CreditState;
    lastPull: string | null;
    onPull: () => void;
}) {
    const gate = pullGate(state.balance);

    return (
        <div className="space-y-4">
            <h3 className="font-display text-2xl">네모 도감</h3>

            <div className="sticker flex items-stretch rounded-nemo bg-paper">
                <div className="min-w-0 flex-1 px-4 py-3">
                    <p className="text-xs font-bold text-ink-soft">{COPY.pullBalance}</p>
                    <p className="font-sans text-2xl font-bold tabular-nums leading-tight">{state.balance}</p>
                </div>
                <div className="min-w-0 flex-1 border-l-2 border-ink px-4 py-3">
                    <p className="text-xs font-bold text-ink-soft">{COPY.pullCost}</p>
                    <p className="font-sans text-2xl font-bold tabular-nums leading-tight">
                        {PULL_COST}
                        <span className="ml-1 text-sm">크레딧</span>
                    </p>
                </div>
            </div>

            <div className="flex h-32 items-center justify-center rounded-nemo border-2 border-dashed border-line px-4 text-center text-xs text-ink-soft">
                손잡이를 돌리는 기계 자리예요. 기계는 #505 시험 화면에서 봐요.
            </div>

            <div className="space-y-2">
                <Button size="lg" className="w-full" disabled={!gate.ok} onClick={onPull}>
                    {COPY.pullButton}
                </Button>
                {lastPull && (
                    <p className="text-center text-sm font-bold" role="status">
                        {lastPull}이 나왔어요
                    </p>
                )}
                {!gate.ok && <p className="text-center text-sm text-ink-soft">{gate.reason}</p>}
            </div>
        </div>
    );
}
