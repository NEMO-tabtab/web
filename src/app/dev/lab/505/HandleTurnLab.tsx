"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button, Checkbox, Chip, PageHeader, PageShell, Section, Text } from "@/components/common";
import { AUTO_DROP_DELAY } from "@/lib/handleTurn/beats";
import { COST_CHOICES, checkGate, collectedKinds, drawFrom, earn, receive, spend } from "@/lib/handleTurn/pull";
import { tickProgress } from "@/lib/handleTurn/sound";
import { NOTCH_CHOICES, TURN_CHOICES, notchTotal, type TurnConfig } from "@/lib/handleTurn/turn";

import { EXPERIMENTS } from "../experiments";
import { AutoPanel } from "./AutoPanel";
import { CollectionPanel } from "./CollectionPanel";
import { HandTurnMachine, type MachineEvent, type MachineHandle } from "./HandTurnMachine";
import { ITEMS, ITEM_IDS } from "./items";
import { ResultCard, type Result } from "./ResultCard";
import { SettingsPanel } from "./SettingsPanel";
import {
    SIZE_CHOICES,
    STORAGE_KEY,
    addRun,
    defaultSaved,
    parseSaved,
    serializeSaved,
    summarizeRuns,
    type Flow,
    type Prefs,
    type Saved,
} from "./storage";
import { LAB_CSS } from "./styles";
import { useFeedback } from "./useFeedback";
import { useSystemReducedMotion } from "./useReducedMotion";

/**
 * idle 크레딧을 넣기 전(등록한 뒤의 흐름에서는 바로 돌릴 수 있다) → inserting 크레딧이 들어가는 중 → ready 돌릴 수 있다
 * → turning 돌리는 중 → dropping 캡슐이 나온다 → landed 캡슐이 멈췄다 → opened 열려서 결과가 보인다
 */
type Phase = "idle" | "inserting" | "ready" | "turning" | "dropping" | "landed" | "opened";

const TURN_TITLES: Record<number, string> = { 0.5: "반 바퀴", 1: "한 바퀴", 1.5: "한 바퀴 반" };
const FLOW_TITLES: Record<Flow, string> = { credit: "크레딧으로 뽑기", register: "등록한 뒤 (동전 없음)" };

/** 캡슐이 멈춘 뒤 열리기까지 */
const OPEN_AFTER_MS = 350;

export default function HandleTurnLab() {
    const [saved, setSaved] = useState<Saved>(defaultSaved);
    const [loaded, setLoaded] = useState(false);
    const [phase, setPhase] = useState<Phase>("idle");
    const [result, setResult] = useState<Result | null>(null);
    const [machineKey, setMachineKey] = useState(0);
    const [tick, setTick] = useState(0);
    const [forceReduced, setForceReduced] = useState(false);

    const machineRef = useRef<MachineHandle>(null);
    const grabAt = useRef<number | null>(null);
    const timers = useRef<number[]>([]);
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
            setSaved((previous) =>
                previous.prefs.flow === "credit"
                    ? { ...previous, balance: earn(previous.balance, previous.prefs.cost) }
                    : previous,
            );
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
    const credit = prefs.flow === "credit";
    const locked = credit && (phase === "idle" || phase === "inserting");
    const canTurn = !credit
        ? phase === "idle" || phase === "ready" || phase === "turning"
        : phase === "ready" || phase === "turning";

    const insert = () => {
        if (!credit || phase !== "idle" || gate.kind !== "ok") return;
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

        const current = savedRef.current.prefs;
        let item: string | null = null;
        if (current.flow === "credit") {
            const picked = drawFrom(ITEMS, Math.random);
            item = picked.id;
            const got = receive(savedRef.current.owned, picked.id);
            pending.current = { kind: "item", id: picked.id, isNew: got.isNew, count: got.count };
        } else {
            pending.current = { kind: "register" };
        }
        setSaved((previous) => ({
            ...previous,
            owned: item ? receive(previous.owned, item).owned : previous.owned,
            pulls: item ? previous.pulls + 1 : previous.pulls,
            runs: addRun(previous.runs, {
                at: Date.now(),
                mode: by === "hand" ? "hand" : "skip",
                ms,
                flow: previous.prefs.flow,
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
            ? credit
                ? gate.kind === "ok"
                    ? "크레딧을 넣으면 손잡이가 돌아요."
                    : gate.kind === "guest"
                      ? "로그인하지 않으면 크레딧이 없어요. (시험용으로 로그인한 사람처럼 보고 있지 않아요)"
                      : "크레딧이 모자라요. 아래 '시험용 도구'로 채울 수 있어요."
                : "손잡이를 손가락으로 원을 그리며 돌려요."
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
                      : credit
                        ? "열렸어요. 한 번 더 뽑으려면 크레딧을 넣어요."
                        : "열렸어요.";

    const summary = summarizeRuns(saved.runs);
    const recent = [...saved.runs].reverse().slice(0, 8);
    const experiment = EXPERIMENTS.find((each) => each.issue === 505);

    return (
        <PageShell className="space-y-6" data-reduced={reduced ? "yes" : "no"}>
            <style>{LAB_CSS}</style>
            <PageHeader
                title="시험: 손으로 돌리는 가챠 손잡이"
                description="가챠 기계의 손잡이를 손가락으로 돌려 캡슐을 꺼내 봐요. 크레딧은 모의 값이라 진짜 크레딧과 상관없어요."
                backHref="/dev/lab"
            />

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
                title="바꾸면 — 손으로 돌리기"
                description="손잡이를 잡고 원을 그리며 돌려요. 손을 떼면 지나온 칸에 걸려 멈춰요."
            >
                <div className="space-y-3">
                    <div className="space-y-1.5" role="group" aria-label="어떤 때의 기계인가">
                        <div className="flex flex-wrap gap-2">
                            {(Object.keys(FLOW_TITLES) as Flow[]).map((flow) => (
                                <Chip
                                    key={flow}
                                    selected={prefs.flow === flow}
                                    onClick={() => change(() => patchPrefs({ flow }))}
                                >
                                    {FLOW_TITLES[flow]}
                                </Chip>
                            ))}
                        </div>
                        <Text size="xs" tone="muted">
                            {credit
                                ? "크레딧을 동전처럼 넣고 돌리면 캡슐에서 카드(시험용 예시)가 나와요."
                                : "등록을 마친 순간의 반응이에요. 캡슐 속은 방금 등록한 물건이고 무작위가 아니에요."}
                        </Text>
                    </div>

                    <div className="sticker space-y-3 rounded-nemo bg-paper p-4">
                        {credit && (
                            <div className="flex items-center justify-between gap-3 text-sm">
                                <span className="font-bold">
                                    크레딧 <span className="font-sans tabular-nums">{saved.balance}</span>개
                                    <span className="font-normal text-ink-soft"> (모의)</span>
                                </span>
                                <span className="text-ink-soft">
                                    한 번에 <span className="font-sans font-bold tabular-nums">{prefs.cost}</span>개
                                </span>
                            </div>
                        )}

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
                            {credit && phase === "idle" && (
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
                                    처음으로{credit ? " (크레딧 돌려받기)" : ""}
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

                    <div className="space-y-2.5">
                        <div className="space-y-1.5" role="group" aria-label="기계 크기">
                            <Text size="xs" weight="bold">
                                기계 크기 (앱의 반응 카드에서는 이보다 훨씬 작아요)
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
                        {credit && (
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
                        )}
                        <Checkbox
                            label="움직임 줄이기를 켠 것처럼 보기"
                            checked={reduced}
                            disabled={systemReduced}
                            onChange={(event) => change(() => setForceReduced(event.target.checked))}
                        />
                        {systemReduced && (
                            <Text size="xs" tone="muted">
                                이 기기는 이미 움직임 줄이기가 켜져 있어요. 돌리는 것은 되고, 기계가 기울거나 캡슐이
                                구르는 움직임만 빠져요.
                            </Text>
                        )}
                    </div>

                    <details className="rounded-xl border border-line bg-cream px-4 py-3 text-sm">
                        <summary className="cursor-pointer font-bold">시험용 도구 (모의 크레딧과 카드)</summary>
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
                                <Chip onClick={() => setSaved((previous) => ({ ...previous, owned: {}, pulls: 0 }))}>
                                    모은 카드 지우기
                                </Chip>
                            </div>
                            <Checkbox
                                label="로그인한 사람처럼 보기 (끄면 크레딧을 쓸 수 없어요)"
                                checked={prefs.signedIn}
                                onChange={(event) => change(() => patchPrefs({ signedIn: event.target.checked }))}
                            />
                            <Text size="xs" tone="muted">
                                진짜 크레딧은 서버가 갖고 있고 앱이 보낸 숫자로 바꾸지 않아요. 이 숫자는 이 기기의
                                시험용이에요.
                            </Text>
                        </div>
                    </details>
                </div>
            </Section>

            {credit && <CollectionPanel owned={saved.owned} pulls={saved.pulls} />}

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
                                {run.mode === "hand" ? `손으로 ${(run.ms / 1000).toFixed(1)}초` : "그냥 열기"} ·{" "}
                                {run.flow === "credit" ? "크레딧" : "등록 뒤"} · 딸깍 {run.notches}번 ·{" "}
                                {TURN_TITLES[run.turns] ?? `${run.turns}바퀴`} · 기계{" "}
                                {SIZE_CHOICES.find((choice) => choice.id === run.size)?.title ?? run.size} ·{" "}
                                {run.sound ? "소리 켬" : "소리 끔"}
                            </li>
                        ))}
                    </ul>
                )}
            </Section>

            <div className="rounded-xl border border-line bg-cream px-4 py-3">
                <Text size="xs" tone="muted">
                    이 화면은 개발자 메뉴에서만 열리고 아무것도 서버로 보내지 않아요. 설정과 기록, 모의 크레딧과 카드는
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
