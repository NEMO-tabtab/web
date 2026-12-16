"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button, Checkbox, Chip, PageHeader, PageShell, Section, Text } from "@/components/common";
import { AUTO_DROP_DELAY } from "@/lib/handleTurn/beats";
import {
    COST_CHOICES,
    DAILY_EARN_CAP,
    EARN_CHOICES,
    checkGate,
    collectedKinds,
    dayKey,
    drawFrom,
    earn,
    earnWithCap,
    earnedOn,
    expectedPullsToComplete,
    receive,
    spend,
} from "@/lib/handleTurn/pull";
import { tickProgress } from "@/lib/handleTurn/sound";
import { NOTCH_CHOICES, TURN_CHOICES, notchTotal, type TurnConfig } from "@/lib/handleTurn/turn";

import { EXPERIMENTS } from "../experiments";
import { AutoPanel } from "./AutoPanel";
import { CollectionPanel } from "./CollectionPanel";
import { HandTurnMachine, type MachineEvent, type MachineHandle } from "./HandTurnMachine";
import { ITEMS, ITEM_IDS } from "./items";
import { OddsPanel } from "./OddsPanel";
import { ItemArtView, ResultCard, type Result } from "./ResultCard";
import { SettingsPanel } from "./SettingsPanel";
import {
    SIZE_CHOICES,
    STORAGE_KEY,
    addRun,
    defaultSaved,
    parseSaved,
    serializeSaved,
    summarizeRuns,
    type Prefs,
    type Saved,
} from "./storage";
import { LAB_CSS } from "./styles";
import { useFeedback } from "./useFeedback";
import { useSystemReducedMotion } from "./useReducedMotion";

/**
 * idle 크레딧을 넣기 전 → inserting 크레딧이 들어가는 중 → ready 돌릴 수 있다
 * → turning 돌리는 중 → dropping 캡슐이 나온다 → landed 캡슐이 멈췄다 → opened 열려서 결과가 보인다
 */
type Phase = "idle" | "inserting" | "ready" | "turning" | "dropping" | "landed" | "opened";

const TURN_TITLES: Record<number, string> = { 0.5: "반 바퀴", 1: "한 바퀴", 1.5: "한 바퀴 반" };

/** 캡슐이 멈춘 뒤 열리기까지 */
const OPEN_AFTER_MS = 350;
/** 크레딧을 받았다는 알림이 떠 있는 시간 */
const NOTICE_MS = 2200;

/**
 * 가챠에 들러 손잡이를 돌려 '네모 도감'을 채우는 시험 화면(#505).
 * 가챠를 하나 모을 때마다 크레딧을 받고(서버가 주는 것을 단추로 흉내 낸다), 크레딧을 동전처럼 넣고 돌리면 도감 카드가 나온다.
 * 빠른 등록 흐름에는 붙이지 않는다 — 가챠에 따로 들르는 자리다(2026-12-16, 사용자가 정함).
 */
export default function HandleTurnLab() {
    const [saved, setSaved] = useState<Saved>(defaultSaved);
    const [loaded, setLoaded] = useState(false);
    const [phase, setPhase] = useState<Phase>("idle");
    const [result, setResult] = useState<Result | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [machineKey, setMachineKey] = useState(0);
    const [tick, setTick] = useState(0);
    const [forceReduced, setForceReduced] = useState(false);

    const machineRef = useRef<MachineHandle>(null);
    const grabAt = useRef<number | null>(null);
    const timers = useRef<number[]>([]);
    const noticeTimer = useRef<number | null>(null);
    const pending = useRef<Result | null>(null);
    const phaseRef = useRef<Phase>(phase);
    const savedRef = useRef<Saved>(saved);

    const { prefs } = saved;
    const systemReduced = useSystemReducedMotion();
    const reduced = systemReduced || forceReduced;
    const feedback = useFeedback(prefs);
    const config: TurnConfig = useMemo(
        () => ({ notches: prefs.notches, turns: prefs.turns }),
        [prefs.notches, prefs.turns],
    );
    const total = notchTotal(config);

    useEffect(() => {
        phaseRef.current = phase;
        savedRef.current = saved;
    });

    // 이 기기에 남긴 설정과 기록을 불러온다. 사용자의 기록 저장소는 아니다(E4)
    useEffect(() => {
        try {
            setSaved(parseSaved(window.localStorage.getItem(STORAGE_KEY)));
        } catch {
            // 저장소를 못 읽으면 처음 값으로 둔다
        }
        setLoaded(true);
    }, []);
    useEffect(() => {
        if (!loaded) return;
        try {
            window.localStorage.setItem(STORAGE_KEY, serializeSaved(saved));
        } catch {
            // 저장소가 가득 찼거나 막혀 있어도 시험은 계속한다
        }
    }, [saved, loaded]);

    useEffect(() => {
        const list = timers.current;
        return () => {
            list.splice(0).forEach((id) => window.clearTimeout(id));
            if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
        };
    }, []);

    const patchPrefs = useCallback((patch: Partial<Prefs>) => {
        setSaved((previous) => ({ ...previous, prefs: { ...previous.prefs, ...patch } }));
    }, []);

    /** 기계를 처음으로 되돌린다. 크레딧을 넣고 아직 뽑지 않았으면 시험용이라 돌려받는다 */
    const resetMachine = useCallback((refund: boolean) => {
        timers.current.splice(0).forEach((id) => window.clearTimeout(id));
        grabAt.current = null;
        pending.current = null;
        const paid = ["inserting", "ready", "turning"].includes(phaseRef.current);
        if (refund && paid) {
            setSaved((previous) => ({ ...previous, balance: earn(previous.balance, previous.prefs.cost) }));
        }
        setTick(0);
        setResult(null);
        setMachineKey((key) => key + 1);
        setPhase("idle");
    }, []);

    /** 고르는 것을 바꾸면 처음으로 돌아가 새 설정으로 다시 해 볼 수 있게 한다 */
    const change = (apply: () => void) => {
        resetMachine(true);
        apply();
    };

    const gate = checkGate({ signedIn: prefs.signedIn, balance: saved.balance, cost: prefs.cost });
    const locked = phase === "idle" || phase === "inserting";
    const canTurn = phase === "ready" || phase === "turning";

    /** 가챠를 하나 모았다고 치고 크레딧을 받는다(진짜 앱에서는 물건을 하나 기록할 때 서버가 준다) */
    const collect = () => {
        const current = savedRef.current;
        const got = earnWithCap({
            balance: current.balance,
            record: current.earned,
            day: dayKey(new Date()),
            amount: current.prefs.earn,
            cap: current.prefs.capOn ? DAILY_EARN_CAP : 0,
        });
        // 가챠를 모은 것은 세고, 크레딧만 하루 한도에 막힌다
        setSaved((previous) => ({
            ...previous,
            balance: got.balance,
            earned: got.record,
            gachas: Math.min(99999, previous.gachas + 1),
        }));
        setNotice(
            got.granted > 0
                ? `크레딧을 ${got.granted}개 받았어요${got.capped ? " (오늘 한도까지)" : ""}`
                : "오늘 받을 수 있는 크레딧은 다 받았어요",
        );
        if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
        noticeTimer.current = window.setTimeout(() => setNotice(null), NOTICE_MS);
    };

    const insert = () => {
        if (phase !== "idle" || gate.kind !== "ok") return;
        feedback.unlock();
        setSaved((previous) => {
            const paid = spend(previous.balance, previous.prefs.cost);
            return paid.ok ? { ...previous, balance: paid.balance } : previous;
        });
        setPhase("inserting");
        machineRef.current?.insertCoin();
    };

    const skip = () => {
        if (!canTurn) return;
        feedback.unlock();
        machineRef.current?.skip();
    };

    const open = useCallback(() => {
        feedback.play("open");
        setResult(pending.current);
        setPhase("opened");
    }, [feedback]);

    const release = (by: "hand" | "skip") => {
        setPhase("dropping");
        const now = performance.now();
        const ms = by === "hand" && grabAt.current !== null ? Math.round(now - grabAt.current) : 0;
        grabAt.current = null;

        // 모두 같은 확률로 하나를 뽑고, 이미 가진 것이어도 그대로 받는다(중복이 있다)
        const picked = drawFrom(ITEMS, Math.random);
        const got = receive(savedRef.current.owned, picked.id);
        pending.current = { id: picked.id, isNew: got.isNew, count: got.count };
        setSaved((previous) => ({
            ...previous,
            owned: receive(previous.owned, picked.id).owned,
            pulls: previous.pulls + 1,
            runs: addRun(previous.runs, {
                at: Date.now(),
                mode: by === "hand" ? "hand" : "skip",
                ms,
                notches: previous.prefs.notches,
                turns: previous.prefs.turns,
                size: previous.prefs.size,
                sound: previous.prefs.sound,
                haptics: previous.prefs.haptics,
                voice: previous.prefs.voice,
            }),
        }));
    };

    /** 기계가 알려 주는 일마다 소리·진동·기록을 맡는다 */
    const onMachineEvent = (event: MachineEvent) => {
        switch (event.type) {
            case "coin":
                feedback.play("coin");
                setPhase("ready");
                break;
            case "grab":
                feedback.unlock();
                if (grabAt.current === null) grabAt.current = performance.now();
                setPhase((current) => (current === "idle" || current === "ready" ? "turning" : current));
                break;
            case "locked":
                feedback.play("locked");
                break;
            case "tick":
                feedback.play("tick", {
                    progress: tickProgress(event.index, event.total),
                    last: event.last,
                    back: event.back,
                });
                setTick(event.back ? event.index - 1 : event.index);
                break;
            case "release":
                release(event.by);
                break;
            case "impact":
                feedback.play("drop");
                break;
            case "land":
                feedback.play("land");
                break;
            case "end":
                setPhase("landed");
                timers.current.push(window.setTimeout(open, OPEN_AFTER_MS));
                break;
        }
    };

    const insertLabel =
        gate.kind === "guest"
            ? "로그인하면 크레딧을 쓸 수 있어요"
            : gate.kind === "unknown"
              ? "크레딧을 불러오는 중이에요"
              : gate.kind === "short"
                ? `크레딧이 ${gate.missing}개 모자라요`
                : `크레딧 ${prefs.cost}개 넣기`;

    const status =
        phase === "idle"
            ? gate.kind === "ok"
                ? "크레딧을 넣으면 손잡이가 돌아요."
                : gate.kind === "guest"
                  ? "로그인하지 않으면 크레딧을 쓸 수 없어요. (시험용으로 로그인하지 않은 사람처럼 보고 있어요)"
                  : "크레딧이 모자라요. 가챠를 하나 모으면 크레딧이 쌓여요."
            : phase === "inserting"
              ? "크레딧이 들어가는 중이에요."
              : phase === "ready"
                ? "손잡이를 손가락으로 원을 그리며 돌려요."
                : phase === "turning"
                  ? `딸깍 ${Math.max(0, tick)}/${total}`
                  : phase === "dropping"
                    ? "캡슐이 나와요."
                    : phase === "landed"
                      ? "캡슐이 멈췄어요."
                      : "열렸어요. 한 번 더 뽑으려면 크레딧을 넣어요.";

    const summary = summarizeRuns(saved.runs);
    const recent = [...saved.runs].reverse().slice(0, 8);
    const experiment = EXPERIMENTS.find((each) => each.issue === 505);
    const expectedPulls = expectedPullsToComplete(ITEMS.length);
    const earnedToday = earnedOn(saved.earned, dayKey(new Date()));
    const creditsToComplete = expectedPulls * prefs.cost;

    return (
        <PageShell className="space-y-6" data-reduced={reduced ? "yes" : "no"}>
            <style>{LAB_CSS}</style>
            <PageHeader
                title="시험: 가챠에 들러 도감 채우기"
                description="가챠를 하나 모을 때마다 크레딧을 받고, 크레딧을 넣어 손잡이를 손가락으로 돌리면 '네모 도감'(시·도 이름 키링) 카드가 나와요. 크레딧은 모의 값이라 진짜 크레딧과 상관없어요."
                backHref="/dev/lab"
            />

            <Section
                title="가챠 들르기"
                description="크레딧을 넣고 손잡이를 잡아 원을 그리며 돌려요. 손을 떼면 지나온 칸에 걸려 멈춰요."
            >
                <div className="space-y-3">
                    <div className="sticker space-y-3 rounded-nemo bg-paper p-4">
                        <div className="space-y-2">
                            <div className="flex items-center justify-between gap-3 text-sm">
                                <span className="font-bold">
                                    크레딧 <span className="font-sans tabular-nums">{saved.balance}</span>개
                                    <span className="font-normal text-ink-soft"> (모의)</span>
                                </span>
                                <span className="text-ink-soft">
                                    한 번에 <span className="font-sans font-bold tabular-nums">{prefs.cost}</span>개
                                </span>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <Button variant="outline" size="sm" onClick={collect}>
                                    가챠 하나 모았어요 (+{prefs.earn})
                                </Button>
                                <span aria-live="polite" className="text-right text-xs text-ink-soft">
                                    {notice ?? `모은 가챠 ${saved.gachas}개 (모의)`}
                                </span>
                            </div>
                            <div className="flex items-center justify-between gap-3 text-xs text-ink-soft">
                                <span>
                                    오늘 받은 크레딧{" "}
                                    <span className="font-sans font-bold tabular-nums">{earnedToday}</span>
                                    {prefs.capOn ? (
                                        <>
                                            /<span className="font-sans tabular-nums">{DAILY_EARN_CAP}</span>
                                        </>
                                    ) : (
                                        " (한도 끔)"
                                    )}
                                </span>
                            </div>
                        </div>

                        {/* overflow 를 걸지 않는다 — 걸면 이 상자가 세로로도 스크롤되어, 돌리는 동안 기계가 손가락 밑에서 움직인다 */}
                        <div className="flex justify-center py-2">
                            <HandTurnMachine
                                key={`${machineKey}-${prefs.size}-${prefs.notches}-${prefs.turns}`}
                                ref={machineRef}
                                size={prefs.size}
                                config={config}
                                reduced={reduced}
                                locked={locked}
                                showWords={prefs.words}
                                onEvent={onMachineEvent}
                            />
                        </div>

                        <p role="status" className="min-h-[1.5rem] text-center text-sm font-bold">
                            {status}
                        </p>

                        <div className="flex flex-wrap justify-center gap-2">
                            {phase === "idle" && (
                                <Button variant="primary" size="md" onClick={insert} disabled={gate.kind !== "ok"}>
                                    {insertLabel}
                                </Button>
                            )}
                            {canTurn && (
                                <Button variant="secondary" size="md" onClick={skip}>
                                    그냥 열기
                                </Button>
                            )}
                            {phase === "opened" && (
                                <Button variant="primary" size="md" onClick={() => resetMachine(false)}>
                                    한 번 더
                                </Button>
                            )}
                            {(phase === "inserting" || phase === "ready" || phase === "turning") && (
                                <Button variant="ghost" size="md" onClick={() => resetMachine(true)}>
                                    처음으로 (크레딧 돌려받기)
                                </Button>
                            )}
                        </div>
                    </div>

                    {result && (
                        <ResultCard
                            result={result}
                            kinds={collectedKinds(saved.owned, ITEM_IDS)}
                            total={ITEMS.length}
                        />
                    )}
                </div>
            </Section>

            <CollectionPanel owned={saved.owned} pulls={saved.pulls} />

            {/* 확률은 화면 맨 아래에 늘 보이게 둔다. 도감의 빈칸 곁에는 붙이지 않는다(결정 기록 0013) */}
            <OddsPanel cost={prefs.cost} />

            <div className="border-t-2 border-dashed border-line pt-6">
                <Text size="sm" weight="bold">
                    여기부터는 시험용 도구예요
                </Text>
                <Text size="xs" tone="muted">
                    앱에 붙일 때는 들어가지 않아요. 소리와 진동, 기계 크기, 크레딧 값을 바꿔 가며 느낌을 견줘 봐요.
                </Text>
            </div>

            <div className="rounded-xl border border-line bg-cream px-4 py-3">
                <Text size="sm" weight="bold">
                    무엇을 보면 되나요
                </Text>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink-soft">
                    {(experiment?.checks ?? []).map((check) => (
                        <li key={check}>{check}</li>
                    ))}
                </ul>
            </div>

            <SettingsPanel prefs={prefs} onChange={patchPrefs} feedback={feedback} />

            <Section
                title="기계와 크레딧 값"
                description="바꾸면 기계가 처음으로 돌아가고, 넣어 둔 크레딧은 돌려받아요."
            >
                <div className="space-y-2.5">
                    <div className="space-y-1.5" role="group" aria-label="기계 크기">
                        <Text size="xs" weight="bold">
                            기계 크기
                        </Text>
                        <div className="flex flex-wrap gap-2">
                            {SIZE_CHOICES.map((choice) => (
                                <Chip
                                    key={choice.id}
                                    selected={prefs.size === choice.id}
                                    onClick={() => change(() => patchPrefs({ size: choice.id }))}
                                >
                                    {choice.title}
                                </Chip>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-1.5" role="group" aria-label="돌리는 양">
                        <Text size="xs" weight="bold">
                            돌리는 양
                        </Text>
                        <div className="flex flex-wrap gap-2">
                            {TURN_CHOICES.map((turns) => (
                                <Chip
                                    key={turns}
                                    selected={prefs.turns === turns}
                                    onClick={() => change(() => patchPrefs({ turns }))}
                                >
                                    {TURN_TITLES[turns]}
                                </Chip>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-1.5" role="group" aria-label="딸깍 횟수">
                        <Text size="xs" weight="bold">
                            한 바퀴의 딸깍 횟수 (지금 기계는 네 번)
                        </Text>
                        <div className="flex flex-wrap gap-2">
                            {NOTCH_CHOICES.map((notches) => (
                                <Chip
                                    key={notches}
                                    selected={prefs.notches === notches}
                                    onClick={() => change(() => patchPrefs({ notches }))}
                                >
                                    {notches}번
                                </Chip>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-1.5" role="group" aria-label="한 번에 드는 크레딧">
                        <Text size="xs" weight="bold">
                            한 번 뽑는 데 드는 크레딧 (시험용 값 — 실제 값은 정해지지 않았어요)
                        </Text>
                        <div className="flex flex-wrap gap-2">
                            {COST_CHOICES.map((cost) => (
                                <Chip
                                    key={cost}
                                    selected={prefs.cost === cost}
                                    onClick={() => change(() => patchPrefs({ cost }))}
                                >
                                    {cost}개
                                </Chip>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-1.5" role="group" aria-label="가챠 하나에 받는 크레딧">
                        <Text size="xs" weight="bold">
                            가챠를 하나 모을 때 받는 크레딧 (시험용 값 — 실제 값은 정해지지 않았어요)
                        </Text>
                        <div className="flex flex-wrap gap-2">
                            {EARN_CHOICES.map((amount) => (
                                <Chip
                                    key={amount}
                                    selected={prefs.earn === amount}
                                    onClick={() => patchPrefs({ earn: amount })}
                                >
                                    {amount}개
                                </Chip>
                            ))}
                        </div>
                    </div>
                    <Checkbox
                        label="움직임 줄이기를 켠 것처럼 보기"
                        checked={reduced}
                        disabled={systemReduced}
                        onChange={(event) => change(() => setForceReduced(event.target.checked))}
                    />
                    {systemReduced && (
                        <Text size="xs" tone="muted">
                            이 기기는 이미 움직임 줄이기가 켜져 있어요. 돌리는 것은 되고, 기계가 기울거나 캡슐이 구르는
                            움직임만 빠져요.
                        </Text>
                    )}
                </div>

                <details className="rounded-xl border border-line bg-cream px-4 py-3 text-sm">
                    <summary className="cursor-pointer font-bold">시험용 도구 (모의 크레딧과 도감)</summary>
                    <div className="mt-3 space-y-3">
                        <div className="flex flex-wrap gap-2">
                            <Chip
                                onClick={() =>
                                    setSaved((previous) => ({ ...previous, balance: earn(previous.balance, 5) }))
                                }
                            >
                                크레딧 +5
                            </Chip>
                            <Chip onClick={() => setSaved((previous) => ({ ...previous, balance: 0 }))}>
                                크레딧 0으로
                            </Chip>
                            <Chip
                                onClick={() =>
                                    setSaved((previous) => ({ ...previous, owned: {}, pulls: 0, gachas: 0 }))
                                }
                            >
                                도감과 모은 가챠 지우기
                            </Chip>
                            <Chip onClick={() => setSaved((previous) => ({ ...previous, earned: null }))}>
                                오늘 받은 크레딧 지우기
                            </Chip>
                        </div>
                        <Checkbox
                            label={`하루 한도(${DAILY_EARN_CAP}개) 적용하기 (끄면 한도 없이 받아 봐요)`}
                            checked={prefs.capOn}
                            onChange={(event) => patchPrefs({ capOn: event.target.checked })}
                        />
                        <Checkbox
                            label="로그인한 사람처럼 보기 (끄면 크레딧을 쓸 수 없어요)"
                            checked={prefs.signedIn}
                            onChange={(event) => change(() => patchPrefs({ signedIn: event.target.checked }))}
                        />
                        <Text size="xs" tone="muted">
                            같은 확률로 {ITEMS.length}가지가 나오고 중복이 있으면, 다 모으려면 평균{" "}
                            <span className="font-sans font-bold tabular-nums">{expectedPulls.toFixed(1)}</span>번을
                            뽑아야 해요. 한 번에 {prefs.cost}개, 가챠 하나에 {prefs.earn}개면 크레딧이 약{" "}
                            <span className="font-sans font-bold tabular-nums">{Math.ceil(creditsToComplete)}</span>
                            개, 가챠를 약{" "}
                            <span className="font-sans font-bold tabular-nums">
                                {Math.ceil(creditsToComplete / prefs.earn)}
                            </span>
                            개 모아야 하는 셈이에요
                            {prefs.capOn && (
                                <>
                                    . 하루에 {DAILY_EARN_CAP}개까지만 받으면 빨라야 약{" "}
                                    <span className="font-sans font-bold tabular-nums">
                                        {Math.ceil(creditsToComplete / DAILY_EARN_CAP)}
                                    </span>
                                    일이 걸려요
                                </>
                            )}
                            (운에 따라 크게 달라요).
                        </Text>
                        <Text size="xs" tone="muted">
                            진짜 크레딧은 서버가 갖고 있고 앱이 보낸 숫자로 바꾸지 않아요. 이 숫자는 이 기기의
                            시험용이에요.
                        </Text>
                        <div className="space-y-1.5">
                            <Text size="xs" weight="bold">
                                키링 열여섯 가지 미리 보기
                            </Text>
                            <ul className="grid grid-cols-4 gap-2" aria-label="키링 미리 보기">
                                {ITEMS.map((item) => (
                                    <li key={item.id} className="flex flex-col items-center gap-0.5">
                                        <ItemArtView item={item} size={64} />
                                        <span className="text-center text-[10px] leading-tight text-ink-soft">
                                            {item.region}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </details>
            </Section>

            <AutoPanel feedback={feedback} />

            <Section
                title="걸린 시간"
                description="손잡이를 잡은 뒤 캡슐이 나오기까지예요. 혼자 도는 기계는 약 0.9초 만에 캡슐이 나와요."
            >
                {summary.hand.count > 0 && summary.hand.avgMs !== null ? (
                    <p className="text-sm">
                        손으로 돌린 <span className="font-sans font-bold tabular-nums">{summary.hand.count}</span>번 ·
                        평균{" "}
                        <span className="font-sans font-bold tabular-nums">
                            {(summary.hand.avgMs / 1000).toFixed(1)}
                        </span>
                        초 (가장 빠른 {((summary.hand.fastestMs ?? 0) / 1000).toFixed(1)}초, 가장 느린{" "}
                        {((summary.hand.slowestMs ?? 0) / 1000).toFixed(1)}초) — 혼자 도는 기계보다 평균{" "}
                        <span className="font-sans font-bold tabular-nums">
                            {Math.max(0, (summary.hand.avgMs - AUTO_DROP_DELAY) / 1000).toFixed(1)}
                        </span>
                        초 더 걸려요. 그냥 열기는 {summary.skip.count}번.
                    </p>
                ) : (
                    <Text size="sm" tone="muted">
                        아직 손으로 돌린 기록이 없어요. 돌려 보면 여기에 쌓여요.
                    </Text>
                )}
                {recent.length > 0 && (
                    <ul className="space-y-0.5 text-xs text-ink-soft" aria-label="최근 기록">
                        {recent.map((run) => (
                            <li key={run.at}>
                                {run.mode === "hand" ? `손으로 ${(run.ms / 1000).toFixed(1)}초` : "그냥 열기"} · 딸깍{" "}
                                {run.notches}번 · {TURN_TITLES[run.turns] ?? `${run.turns}바퀴`} · 기계{" "}
                                {SIZE_CHOICES.find((choice) => choice.id === run.size)?.title ?? run.size} ·{" "}
                                {run.sound ? "소리 켬" : "소리 끔"}
                            </li>
                        ))}
                    </ul>
                )}
            </Section>

            <div className="rounded-xl border border-line bg-cream px-4 py-3">
                <Text size="xs" tone="muted">
                    이 화면은 개발자 메뉴에서만 열리고 아무것도 서버로 보내지 않아요. 설정과 기록, 모의 크레딧과 도감은
                    이 기기에만 남고 사용자의 물건 기록과는 따로예요.
                </Text>
                <div className="mt-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            try {
                                window.localStorage.removeItem(STORAGE_KEY);
                            } catch {
                                // 지울 수 없어도 화면은 처음으로 돌린다
                            }
                            setSaved(defaultSaved());
                            resetMachine(false);
                        }}
                    >
                        시험 기록과 설정 모두 지우기
                    </Button>
                </div>
            </div>
        </PageShell>
    );
}
