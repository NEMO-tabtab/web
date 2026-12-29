"use client";

import { useEffect, useRef, useState } from "react";

import { Button, Checkbox, Chip, PageHeader, PageShell, Section, Text } from "@/components/common";
import { Nemo } from "@/components/nemo/Nemo";
import { cn } from "@/lib/cn";

import { EMPTY_STATE, clearState, finishRun, readState, writeState, type LabState, type Prefs } from "./storage";
import { LAB_CSS } from "./styles";
import { useSystemReducedMotion } from "./useReducedMotion";
import {
    CAP_CHOICES,
    DURATION_CHOICES,
    STALL,
    TAPS_PER_CREDIT_CHOICES,
    TOTAL_MB,
    boxLook,
    canEarn,
    countTap,
    creditsFor,
    crossedCredit,
    isCapped,
    isStalled,
    phaseAt,
    progressAt,
    receivedMb,
    secondsLeft,
    settle,
    tapsToNext,
    type CreditRule,
    type DownloadPlan,
    type SettleReason,
} from "./waitBox";

/** 진동의 길이(ms). 짧고 약하게 — 길수록 둔하게 느껴진다. 아이폰 사파리는 진동을 지원하지 않는 것으로 알고 있다 */
const HAPTIC = { tap: 8, credit: 18, open: [12, 40, 20] } as const;

function vibrationSupported(): boolean {
    return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

function buzz(pattern: number | readonly number[]) {
    if (!vibrationSupported()) return;
    try {
        navigator.vibrate(typeof pattern === "number" ? pattern : [...pattern]);
    } catch {
        // 거절되면 아무 일도 없다
    }
}

/** idle 받기 전(묻는 카드) → running 받는 중(닫힌 상자) → open 다 받음(열린 상자) */
type RunStatus = "idle" | "running" | "open";

interface RunState {
    status: RunStatus;
    startedAt: number;
    plan: DownloadPlan;
    rule: CreditRule;
    /** 받기를 시작할 때 크레딧을 받을 수 있었는가 */
    eligible: boolean;
    taps: number;
    lastTapAt: number | null;
    openedAt: number | null;
    settled: { credits: number; reason: SettleReason } | null;
}

const IDLE: RunState = {
    status: "idle",
    startedAt: 0,
    plan: { durationMs: 0, stall: false },
    rule: { tapsPerCredit: 10, cap: 3 },
    eligible: false,
    taps: 0,
    lastTapAt: null,
    openedAt: null,
    settled: null,
};

/** '+1'이 떠 있는 시간(ms) — styles.ts 의 lab563-plus 와 같다 */
const PLUS_MS = 900;

const clock = () => performance.now();

function CreditDots({ earned, cap }: { earned: number; cap: number }) {
    return (
        <span className="flex items-center gap-1.5" aria-hidden="true">
            {Array.from({ length: cap }, (_, index) => (
                <span
                    key={index}
                    className={cn(
                        "lab563-dot inline-block size-3 rounded-full border-2 border-ink",
                        index < earned ? "bg-ink" : "bg-paper",
                    )}
                    data-fresh={index === earned - 1 ? "yes" : "no"}
                />
            ))}
        </span>
    );
}

export default function WaitBoxLab() {
    const [lab, setLab] = useState<LabState>(EMPTY_STATE);
    const [loaded, setLoaded] = useState(false);
    const [run, setRun] = useState<RunState>(IDLE);
    const [now, setNow] = useState(0);
    const [forceReduced, setForceReduced] = useState(false);
    const [hitSide, setHitSide] = useState<"l" | "r">("l");
    const [pluses, setPluses] = useState<number[]>([]);
    const [announce, setAnnounce] = useState("");
    const [vibrates, setVibrates] = useState<boolean | null>(null);
    const timers = useRef<number[]>([]);
    // 빠르게 여러 번 쳐도 한 번도 놓치지 않게, 친 횟수는 그리기와 따로 바로 센다
    const tapsRef = useRef(0);

    const systemReduced = useSystemReducedMotion();
    const reduced = systemReduced || forceReduced;
    const prefs = lab.prefs;

    useEffect(() => {
        setLab(readState());
        setLoaded(true);
        setVibrates(vibrationSupported());
        const pending = timers.current;
        return () => {
            pending.splice(0).forEach((id) => window.clearTimeout(id));
        };
    }, []);

    useEffect(() => {
        if (loaded) writeState(lab);
    }, [lab, loaded]);

    // 받는 동안과 열린 직후에는 시계를 돌려 진행·표정을 다시 그린다
    useEffect(() => {
        if (run.status === "idle") return;
        setNow(clock());
        const id = window.setInterval(() => setNow(clock()), 100);
        return () => window.clearInterval(id);
    }, [run.status]);

    const elapsed = run.status === "idle" ? 0 : Math.max(0, now - run.startedAt);
    const phase = run.status === "running" ? phaseAt(elapsed, run.plan) : run.status === "open" ? "open" : "waiting";

    // 다 받으면 한 번만: 서버에 친 횟수를 알리고(모의) 크레딧을 받아 잔액에 더한 뒤 상자를 연다
    useEffect(() => {
        if (run.status !== "running" || phaseAt(now - run.startedAt, run.plan) !== "open") return;
        const result = settle({
            taps: run.taps,
            rule: run.rule,
            signedIn: prefs.signedIn,
            onceOnly: prefs.onceOnly,
            alreadyRewarded: lab.rewarded,
        });
        setRun({ ...run, status: "open", openedAt: clock(), settled: result });
        setLab((state) =>
            finishRun(state, {
                at: Date.now(),
                durationS: Math.round(run.plan.durationMs / 1000),
                stall: run.plan.stall,
                taps: run.taps,
                credits: result.credits,
                tapsPerCredit: run.rule.tapsPerCredit,
                cap: run.rule.cap,
                signedIn: prefs.signedIn,
            }),
        );
        if (prefs.haptics) buzz(HAPTIC.open);
        setAnnounce(
            result.credits > 0 ? `다 받았어요. 크레딧 ${result.credits}개를 받았어요.` : "다 받았어요. 준비됐어요.",
        );
    }, [now, run, prefs.signedIn, prefs.onceOnly, prefs.haptics, lab.rewarded]);

    const changePrefs = (patch: Partial<Prefs>) =>
        setLab((state) => ({ ...state, prefs: { ...state.prefs, ...patch } }));

    const start = () => {
        tapsRef.current = 0;
        setPluses([]);
        setAnnounce("");
        const at = clock();
        setNow(at);
        setRun({
            status: "running",
            startedAt: at,
            plan: { durationMs: prefs.durationS * 1000, stall: prefs.stall },
            rule: { tapsPerCredit: prefs.tapsPerCredit, cap: prefs.cap },
            eligible: canEarn({ signedIn: prefs.signedIn, onceOnly: prefs.onceOnly, alreadyRewarded: lab.rewarded }),
            taps: 0,
            lastTapAt: null,
            openedAt: null,
            settled: null,
        });
    };

    const stop = () => {
        tapsRef.current = 0;
        setPluses([]);
        setAnnounce("");
        setRun(IDLE);
    };

    const tap = () => {
        if (run.status !== "running") return;
        const at = clock();
        if (phaseAt(at - run.startedAt, run.plan) !== "waiting") return;
        const before = tapsRef.current;
        const after = countTap(before, "waiting");
        tapsRef.current = after;
        const gained = run.eligible && crossedCredit(before, after, run.rule);
        setRun((state) => (state.status === "running" ? { ...state, taps: after, lastTapAt: at } : state));
        setHitSide((side) => (side === "l" ? "r" : "l"));
        setNow(at);
        if (gained) {
            setPluses((list) => [...list.slice(-2), after]);
            timers.current.push(
                window.setTimeout(() => setPluses((list) => list.filter((id) => id !== after)), PLUS_MS),
            );
            setAnnounce(`크레딧이 하나 늘었어요. 받을 크레딧 ${creditsFor(after, run.rule)}개.`);
        }
        if (prefs.haptics) buzz(gained ? HAPTIC.credit : HAPTIC.tap);
    };

    const resetAll = () => {
        stop();
        clearState();
        setLab(EMPTY_STATE);
    };

    const running = run.status === "running";
    const progress = run.status === "open" ? 1 : running ? progressAt(elapsed, run.plan) : 0;
    const stalled = running && isStalled(elapsed, run.plan);
    const look = boxLook({
        phase,
        sinceTapMs: run.lastTapAt === null ? null : now - run.lastTapAt,
        sinceOpenMs: run.openedAt === null ? null : now - run.openedAt,
    });
    const lookName = phase === "open" ? "open" : look.pose === "sleep" ? "sleep" : "awake";
    // 받기 전에는 다음 받기에 쓸 설정으로 보여 준다
    const shownRule: CreditRule =
        run.status === "idle" ? { tapsPerCredit: prefs.tapsPerCredit, cap: prefs.cap } : run.rule;
    const earned = creditsFor(run.taps, shownRule);
    const capped = isCapped(run.taps, shownRule);
    const toNext = tapsToNext(run.taps, shownRule);
    const alreadyRewarded = prefs.signedIn && prefs.onceOnly && lab.rewarded;

    return (
        <PageShell className="space-y-6">
            <style>{LAB_CSS}</style>
            <PageHeader
                title="시험: 받는 동안 상자 치기"
                description="오리는 파일을 받는 동안 닫힌 네모 상자를 쳐 봐요. 다 받으면 네모가 열려요. 받는 것도 크레딧도 흉내라 아무것도 받거나 보내지 않아요."
                backHref="/dev/lab"
            />

            <div className="rounded-xl border border-line bg-cream px-4 py-3">
                <Text size="sm" weight="bold">
                    무엇을 보면 되나요
                </Text>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink-soft">
                    <li>기다리는 동안 상자를 치고 싶어지는지, 치는 손맛(찌그러짐·튕김·진동)이 괜찮은지</li>
                    <li>몇 번에 크레딧 하나, 한 번 받을 때 최대 몇 개가 ‘조금’으로 느껴지는지</li>
                    <li>‘+1’과 크레딧 칸이 조용한지, 크레딧 때문에 기다림이 길게 느껴지지 않는지</li>
                    <li>다 받았을 때 네모가 열리는 순간이 알아보기 쉬운지</li>
                </ul>
            </div>

            <Section
                title="받아 보기"
                description="가짜 휴대폰 화면이에요. ‘받기’를 누르면 정한 시간 동안 받는 흉내를 내요."
            >
                <div
                    className="sticker relative isolate mx-auto flex min-h-[480px] w-full max-w-[360px] flex-col overflow-hidden rounded-nemo bg-paper"
                    data-reduced={reduced ? "yes" : "no"}
                    role="group"
                    aria-label="받는 동안 상자 치기 시험 무대 (가짜 화면)"
                >
                    {/* 위: 받는 상태 */}
                    <div className="space-y-2 p-4">
                        {run.status === "idle" && (
                            <>
                                <p className="font-bold">물건을 오리는 파일을 받을까요?</p>
                                <Text size="sm" tone="muted">
                                    {TOTAL_MB}MB예요. 처음 한 번만 받아요.
                                </Text>
                            </>
                        )}
                        {running && (
                            <>
                                <p className="font-bold">물건을 오리는 파일을 받고 있어요</p>
                                <div
                                    className="h-2 w-full overflow-hidden rounded-full bg-sand"
                                    role="progressbar"
                                    aria-label="받은 양"
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                    aria-valuenow={Math.round(progress * 100)}
                                >
                                    <div
                                        className="lab563-bar h-full rounded-full bg-ink"
                                        style={{ width: `${progress * 100}%` }}
                                    />
                                </div>
                                <div className="flex items-baseline justify-between gap-2 text-xs text-ink-soft">
                                    <span className="tabular-nums">
                                        {receivedMb(progress)}MB / {TOTAL_MB}MB
                                    </span>
                                    <span className="tabular-nums">
                                        {stalled
                                            ? "잠깐 멈췄어요. 곧 이어 받아요"
                                            : `약 ${secondsLeft(elapsed, run.plan)}초 남았어요`}
                                    </span>
                                </div>
                                <Text size="xs" tone="muted">
                                    처음 한 번만 받아요. 다 받으면 네모가 열려요.
                                </Text>
                            </>
                        )}
                        {run.status === "open" && (
                            <>
                                <p className="font-bold">준비됐어요</p>
                                <Text size="sm" tone="muted">
                                    이제 사진에서 물건을 오릴 수 있어요.
                                </Text>
                            </>
                        )}
                    </div>

                    {/* 가운데: 네모 상자 */}
                    <div className="relative flex flex-1 flex-col items-center justify-center gap-3 px-4">
                        <div className="relative">
                            {running ? (
                                <button
                                    type="button"
                                    onClick={tap}
                                    aria-label="네모 상자 치기"
                                    className="flex size-44 select-none items-center justify-center rounded-nemo [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] [touch-action:manipulation] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                                >
                                    <span
                                        className="lab563-box pointer-events-none block"
                                        data-look={lookName}
                                        data-hit={lookName === "awake" ? hitSide : undefined}
                                    >
                                        <Nemo pose={look.pose} expression={look.expression} size={132} />
                                    </span>
                                </button>
                            ) : (
                                <div className="flex size-44 items-center justify-center">
                                    <span className="lab563-box block" data-look={lookName}>
                                        {run.status === "open" ? (
                                            <Nemo pose={look.pose} expression={look.expression} size={132} />
                                        ) : (
                                            <Nemo pose="sleep" size={132} />
                                        )}
                                    </span>
                                </div>
                            )}
                            {pluses.map((id) => (
                                <span
                                    key={id}
                                    className="lab563-plus pointer-events-none absolute right-0 top-2 z-10 rounded-full bg-ink px-2 py-0.5 text-xs font-bold text-paper"
                                    aria-hidden="true"
                                >
                                    +1
                                </span>
                            ))}
                        </div>

                        {running && run.taps === 0 && (
                            <Text size="sm" tone="muted">
                                상자를 톡톡 쳐 봐도 돼요
                            </Text>
                        )}

                        {running && run.eligible && (
                            <div className="flex min-h-6 flex-col items-center gap-1">
                                <span className="flex items-center gap-2 text-xs text-ink-soft">
                                    <span>받을 크레딧</span>
                                    <CreditDots earned={earned} cap={run.rule.cap} />
                                </span>
                                {capped && (
                                    <Text size="xs" tone="muted">
                                        이번에 받을 크레딧은 다 모였어요.
                                    </Text>
                                )}
                            </div>
                        )}

                        {running && !run.eligible && alreadyRewarded && (
                            <Text size="xs" tone="muted">
                                상자 크레딧은 처음 받을 때 한 번만 받아요.
                            </Text>
                        )}

                        {run.status === "open" && run.settled && run.settled.credits > 0 && (
                            <p className="rounded-full border-2 border-ink px-3 py-1 text-sm font-bold">
                                크레딧 {run.settled.credits}개를 받았어요
                            </p>
                        )}
                    </div>

                    {/* 아래: 누르는 것 */}
                    <div className="p-4">
                        {run.status === "idle" && (
                            <Button size="lg" fullWidth onClick={start} disabled={!loaded}>
                                받기
                            </Button>
                        )}
                        {running && (
                            <Button size="lg" variant="ghost" fullWidth onClick={stop}>
                                그만 받기 (시험 처음으로)
                            </Button>
                        )}
                        {run.status === "open" && (
                            <Button size="lg" fullWidth onClick={stop}>
                                계속하기
                            </Button>
                        )}
                    </div>

                    <p className="sr-only" aria-live="polite">
                        {announce}
                    </p>
                </div>

                <dl className="mx-auto mt-3 grid max-w-[360px] grid-cols-2 gap-x-3 gap-y-1 rounded-xl border border-line px-4 py-3 text-xs">
                    <dt className="text-ink-soft">친 횟수</dt>
                    <dd className="text-right tabular-nums" data-testid="lab563-taps">
                        {run.taps}번
                    </dd>
                    <dt className="text-ink-soft">받을 크레딧</dt>
                    <dd className="text-right tabular-nums" data-testid="lab563-earned">
                        {run.eligible || run.status === "idle" ? `${earned} / ${shownRule.cap}` : "받지 않음"}
                    </dd>
                    <dt className="text-ink-soft">다음 크레딧까지</dt>
                    <dd className="text-right tabular-nums">
                        {!run.eligible && run.status !== "idle" ? "-" : toNext === null ? "다 받음" : `${toNext}번`}
                    </dd>
                    <dt className="text-ink-soft">모의 잔액</dt>
                    <dd className="text-right tabular-nums" data-testid="lab563-balance">
                        {lab.balance}크레딧
                    </dd>
                </dl>
            </Section>

            <Section title="설정" description="받는 동안에는 바꿀 수 없어요. 다음 받기부터 적용돼요.">
                <div className="space-y-4">
                    <div className="space-y-1.5" role="group" aria-label="받는 데 걸리는 시간">
                        <Text size="xs" weight="bold">
                            받는 데 걸리는 시간
                        </Text>
                        <div className="flex flex-wrap gap-2">
                            {DURATION_CHOICES.map((seconds) => (
                                <Chip
                                    key={seconds}
                                    selected={prefs.durationS === seconds}
                                    disabled={running}
                                    onClick={() => changePrefs({ durationS: seconds })}
                                >
                                    {seconds}초
                                </Chip>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-1.5" role="group" aria-label="몇 번 치면 크레딧 하나">
                        <Text size="xs" weight="bold">
                            몇 번 치면 크레딧 하나
                        </Text>
                        <div className="flex flex-wrap gap-2">
                            {TAPS_PER_CREDIT_CHOICES.map((taps) => (
                                <Chip
                                    key={taps}
                                    selected={prefs.tapsPerCredit === taps}
                                    disabled={running}
                                    onClick={() => changePrefs({ tapsPerCredit: taps })}
                                >
                                    {taps}번
                                </Chip>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-1.5" role="group" aria-label="한 번 받을 때 최대">
                        <Text size="xs" weight="bold">
                            한 번 받을 때 최대
                        </Text>
                        <div className="flex flex-wrap gap-2">
                            {CAP_CHOICES.map((cap) => (
                                <Chip
                                    key={cap}
                                    selected={prefs.cap === cap}
                                    disabled={running}
                                    onClick={() => changePrefs({ cap })}
                                >
                                    {cap}크레딧
                                </Chip>
                            ))}
                        </div>
                        <Text size="xs" tone="muted">
                            하루에 받을 수 있는 크레딧(10)도 이 안에 들어가요. 시험 화면은 하루 한도를 세지 않아요.
                        </Text>
                    </div>
                    <div className="space-y-2">
                        <Checkbox
                            label={`중간에 ${STALL.ms / 1000}초 멈췄다 이어 받기`}
                            checked={prefs.stall}
                            disabled={running}
                            onChange={(event) => changePrefs({ stall: event.target.checked })}
                        />
                        <Checkbox
                            label="로그인한 사람처럼 보기 (끄면 상자는 반응하지만 크레딧 칸이 없어요)"
                            checked={prefs.signedIn}
                            disabled={running}
                            onChange={(event) => changePrefs({ signedIn: event.target.checked })}
                        />
                        <Checkbox
                            label="계정마다 처음 한 번만 주기 (서버에 제안하는 규칙)"
                            checked={prefs.onceOnly}
                            disabled={running}
                            onChange={(event) => changePrefs({ onceOnly: event.target.checked })}
                        />
                        <Checkbox
                            label="진동"
                            checked={prefs.haptics}
                            onChange={(event) => changePrefs({ haptics: event.target.checked })}
                        />
                        {vibrates === false && (
                            <Text size="xs" tone="muted">
                                이 기기(브라우저)는 진동을 지원하지 않아요. 아이폰 사파리가 그래요.
                            </Text>
                        )}
                        <Checkbox
                            label="움직임 줄이기를 켠 것처럼 보기"
                            checked={reduced}
                            disabled={systemReduced}
                            onChange={(event) => setForceReduced(event.target.checked)}
                        />
                        {systemReduced && (
                            <Text size="xs" tone="muted">
                                이 기기는 이미 움직임 줄이기가 켜져 있어서 표정만 바뀌어요.
                            </Text>
                        )}
                    </div>
                </div>
            </Section>

            <Section title="지난 시험" description="결과를 이슈에 옮겨 적을 때 보세요. 이 기기에만 남아요.">
                {lab.runs.length === 0 ? (
                    <Text size="sm" tone="muted">
                        아직 끝까지 받아 본 시험이 없어요.
                    </Text>
                ) : (
                    <ul className="space-y-1.5 text-sm">
                        {lab.runs.map((item) => (
                            <li key={item.at} className="rounded-lg border border-line px-3 py-2 tabular-nums">
                                {new Date(item.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}{" "}
                                · {item.durationS}초{item.stall ? "(멈춤)" : ""} · {item.taps}번 쳐서 크레딧{" "}
                                {item.credits}개 ({item.tapsPerCredit}번에 하나, 최대 {item.cap}개)
                                {item.signedIn ? "" : " · 로그인 안 함"}
                            </li>
                        ))}
                    </ul>
                )}
                <div className="mt-3">
                    <Button variant="ghost" size="lg" onClick={resetAll}>
                        시험 기록 지우기
                    </Button>
                </div>
            </Section>
        </PageShell>
    );
}
