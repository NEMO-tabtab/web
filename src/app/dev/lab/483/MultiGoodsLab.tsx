"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Button, Card, Chip, Heading, PageShell, Text } from "@/components/common";
import { FIRST_DOWNLOAD_BYTES, isCutterReady, saliencyOf } from "@/lib/cutout/engine";
import { pickLift, type Spot } from "@/lib/cutout/lift";
import { HOLD_MS, createLongPress } from "@/lib/cutout/longPress";
import { resizeMask, type Mask } from "@/lib/cutout/mask";
import {
    SAM_DOWNLOAD_MB,
    embedImage,
    isSamReady,
    prepareSam,
    samFailureText,
    segmentWithPoints,
    type SamEmbedding,
} from "@/lib/cutout/mobileSam";
import { loadToCanvas } from "@/lib/cutout/render";
import { cn } from "@/lib/cn";

import { addCandidate, candidateAt, findCandidates, removeCandidate, type Candidate, type Found } from "./candidates";
import { cssColorOf, paintCutout, paintOverlay } from "./drawing";
import { SCENES, SCENE_HEIGHT, SCENE_WIDTH, drawScene, sceneById, sceneMask } from "./sample";

type Phase = "idle" | "running" | "ready" | "error";

/** 작은 덩어리를 거르는 세기 세 가지 */
const SMALL_CHOICES = [
    { id: "many", title: "많이 거름", minShare: 0.01 },
    { id: "normal", title: "보통", minShare: 0.004 },
    { id: "few", title: "조금", minShare: 0.001 },
] as const;

const megabytes = (bytes: number) => `${Math.round(bytes / 1024 / 1024)}MB`;

/** 되돌릴 수 있는 고치기의 수 */
const HISTORY_LIMIT = 30;

/** 사진을 꾹 눌러 찾는 모델이 읽은 결과를 사진(캔버스)마다 한 번만 만든다 — 읽기는 느리다 */
const embeddings = new WeakMap<HTMLCanvasElement, Promise<SamEmbedding>>();

function embeddingOf(source: HTMLCanvasElement): Promise<SamEmbedding> {
    let found = embeddings.get(source);
    if (!found) {
        found = embedImage(source);
        embeddings.set(source, found);
        // 실패하면 다음에 다시 해 볼 수 있게 잊는다
        found.catch(() => embeddings.delete(source));
    }
    return found;
}

/** 후보 하나를 오려 보여 주는 칸 */
function CutoutThumb({ source, found, candidate }: { source: HTMLCanvasElement; found: Found; candidate: Candidate }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        if (ref.current) paintCutout(ref.current, source, found, candidate);
    }, [source, found, candidate]);
    return <canvas ref={ref} className="max-h-24 max-w-full object-contain" aria-hidden />;
}

export default function MultiGoodsLab() {
    const [phase, setPhase] = useState<Phase>("idle");
    const [message, setMessage] = useState<string | null>(null);
    const [source, setSource] = useState<HTMLCanvasElement | null>(null);
    const [soft, setSoft] = useState<Mask | null>(null);
    const [modelMs, setModelMs] = useState<number | null>(null);
    const [label, setLabel] = useState<string | null>(null);

    const [threshold, setThreshold] = useState(0.5);
    const [split, setSplit] = useState(0);
    const [small, setSmall] = useState<(typeof SMALL_CHOICES)[number]["id"]>("normal");
    const [showOverlay, setShowOverlay] = useState(true);
    const [off, setOff] = useState<ReadonlySet<number>>(new Set());

    // 손으로 고친 것(#483): 처음 찾은 결과(`base`) 위에 지우고 더한 결과를 얹고, 직전 모습을 쌓아 두어 되돌린다
    const [edited, setEdited] = useState<Found | null>(null);
    const [history, setHistory] = useState<(Found | null)[]>([]);
    const [note, setNote] = useState<string | null>(null);
    /** 지금 누르고 있는 자리와, 찾고 있는 자리 */
    const [pressing, setPressing] = useState<Spot | null>(null);
    const [waiting, setWaiting] = useState<Spot | null>(null);
    /** 가장 마지막에 시작한 찾기의 번호. 늦게 끝난 예전 찾기의 결과는 버린다 */
    const turn = useRef(0);
    /** 꾹 누른 직후에 손을 뗄 때 번호 단추가 눌린 것으로 세지 않게 한다 */
    const suppressClick = useRef(false);
    const spot = useRef<Spot>({ x: 0.5, y: 0.5 });

    const photoRef = useRef<HTMLCanvasElement>(null);
    const overlayRef = useRef<HTMLCanvasElement>(null);
    const minShare = SMALL_CHOICES.find((each) => each.id === small)?.minShare ?? 0.004;

    // 마스크나 설정이 바뀌면 후보를 다시 찾는다. 걸린 시간도 함께 잰다
    const result = useMemo(() => {
        if (!soft) return null;
        const startedAt = performance.now();
        const found = findCandidates(soft, { threshold, split, minShare });
        return { found, ms: Math.round(performance.now() - startedAt) };
    }, [soft, threshold, split, minShare]);
    const base = result?.found ?? null;
    const found = edited ?? base;

    // 처음 찾은 결과가 새로 정해지면(사진·기준을 바꿈) 고친 것은 지우고 모두 고른 상태로 시작한다
    useEffect(() => {
        setOff(new Set());
        setEdited(null);
        setHistory([]);
        setNote(null);
        turn.current += 1;
    }, [base]);

    /** 화면에 보이는 번호 — 읽는 순서의 자리. 아이디는 고쳐도 그대로라서 따로 센다 */
    const numberOf = useMemo(() => new Map((found?.candidates ?? []).map((c, i) => [c.id, i + 1])), [found]);

    // 이벤트와 비동기 일 안에서 가장 새 값을 읽으려고 ref 에 담아 둔다
    const latest = useRef({ found, source });
    useEffect(() => {
        latest.current = { found, source };
    });

    const selected = useMemo(
        () => new Set((found?.candidates ?? []).map((c) => c.id).filter((id) => !off.has(id))),
        [found, off],
    );

    useEffect(() => {
        const canvas = photoRef.current;
        if (!canvas || !source) return;
        canvas.width = source.width;
        canvas.height = source.height;
        canvas.getContext("2d")?.drawImage(source, 0, 0);
    }, [source]);

    useEffect(() => {
        if (overlayRef.current && found) paintOverlay(overlayRef.current, found, selected);
    }, [found, selected]);

    const toggle = (id: number) => {
        // 꾹 누른 뒤에 손을 떼며 생긴 눌림은 번호를 켜고 끄는 것으로 세지 않는다
        if (suppressClick.current) {
            suppressClick.current = false;
            return;
        }
        setOff((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    /** 고친 결과를 받아들이고, 직전 모습을 되돌리기에 쌓는다 */
    const commit = (next: Found) => {
        setHistory((prev) => [...prev.slice(-(HISTORY_LIMIT - 1)), edited]);
        setEdited(next);
    };

    const remove = (candidate: Candidate) => {
        if (!found) return;
        const number = numberOf.get(candidate.id);
        commit(removeCandidate(found, candidate.id));
        setNote(`${number}번을 지웠어요. 잘못 지웠으면 '되돌리기'를 눌러 주세요.`);
    };

    const undo = () => {
        const previous = history[history.length - 1];
        if (previous === undefined) return;
        setHistory(history.slice(0, -1));
        setEdited(previous);
        setNote("방금 고친 것을 되돌렸어요.");
    };

    const resetEdits = () => {
        setEdited(null);
        setHistory([]);
        setNote("고친 것을 모두 지우고 처음 찾은 결과로 돌아왔어요.");
    };

    /**
     * 꾹 눌렀다. 찾은 물건 위면 그 물건을 지우고, 빈 곳이면 그 자리의 물건을 찾아 더한다.
     * 찾는 것은 앱의 '꾹 눌러 오리기'(#462)와 같은 모델이라 처음 한 번 파일을 받는다.
     */
    const correct = async (at: Spot) => {
        const { found: current, source: photo } = latest.current;
        if (!current || !photo || waiting) return;
        navigator.vibrate?.(15);
        const hit = candidateAt(current, at);
        if (hit) {
            remove(hit);
            return;
        }
        turn.current += 1;
        const mine = turn.current;
        setWaiting(at);
        setNote(null);
        try {
            if (!(await isSamReady())) {
                if (!window.confirm(`꾹 눌러 찾으려면 처음 한 번 약 ${SAM_DOWNLOAD_MB}MB를 받아요. 계속할까요?`)) {
                    setNote("파일을 받지 않아서 찾지 않았어요. 찾은 물건을 지우는 것은 받지 않아도 돼요.");
                    return;
                }
                await prepareSam((loaded, total) => {
                    if (turn.current === mine) setNote(`모델을 받는 중이에요… ${Math.round((loaded / total) * 100)}%`);
                });
            }
            if (turn.current !== mine) return;
            setNote("사진을 읽는 중이에요… 처음 한 번은 몇 초 걸려요.");
            const result = await segmentWithPoints(await embeddingOf(photo), [{ ...at, label: 1 }]);
            if (turn.current !== mine) return;
            const picked = pickLift(result.candidates, result.ious, at);
            if (!picked) {
                setNote("여기에서는 물건을 찾지 못했어요. 물건 위를 꾹 눌러 주세요.");
                return;
            }
            // 고치는 사이에 다른 고침이 있었을 수 있으니, 가장 새 결과 위에 더한다
            const latestFound = latest.current.found;
            if (!latestFound) return;
            const added = addCandidate(latestFound, resizeMask(picked.mask, latestFound.width, latestFound.height));
            if (!added) {
                setNote("여기에서는 물건을 찾지 못했어요. 물건 위를 꾹 눌러 주세요.");
                return;
            }
            commit(added.found);
            const number = added.found.candidates.findIndex((c) => c.id === added.id) + 1;
            setNote(`${number}번으로 더했어요. 마음에 안 들면 '되돌리기'를 눌러 주세요.`);
        } catch (error) {
            if (turn.current === mine) setNote(samFailureText(error));
        } finally {
            if (turn.current === mine) setWaiting(null);
        }
    };

    const handlers = useRef({ correct });
    useEffect(() => {
        handlers.current = { correct };
    });
    const [press] = useState(() =>
        createLongPress({
            onStart: () => setPressing(spot.current),
            onHold: () => {
                setPressing(null);
                suppressClick.current = true;
                void handlers.current.correct(spot.current);
            },
            onEnd: () => setPressing(null),
        }),
    );
    useEffect(() => () => press.cancel(), [press]);

    const showScene = (id: string) => {
        const scene = sceneById(id);
        const canvas = document.createElement("canvas");
        canvas.width = SCENE_WIDTH * 200;
        canvas.height = SCENE_HEIGHT * 200;
        const context = canvas.getContext("2d");
        if (!context) return;
        drawScene(context, scene, canvas.width, canvas.height);
        setSource(canvas);
        setSoft(sceneMask(scene, 400, 300));
        setModelMs(null);
        setLabel(`견본: ${scene.title}`);
        setMessage(scene.summary);
        setPhase("ready");
    };

    const onPick = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setMessage(null);
        // 처음에는 모델을 받아야 한다 — 사용자가 사진을 고른 지금 한 번만 묻는다(결정 기록 0010)
        if (!(await isCutterReady()) && !window.confirm(`처음에는 오리기 모델(약 ${megabytes(FIRST_DOWNLOAD_BYTES)})을 받아요. 계속할까요?`)) {
            return;
        }
        setPhase("running");
        try {
            const photo = await loadToCanvas(file);
            const startedAt = performance.now();
            const map = await saliencyOf(photo);
            setModelMs(Math.round(performance.now() - startedAt));
            setSource(photo);
            setSoft(map);
            setLabel(`내 사진 ${photo.width}×${photo.height}`);
            setPhase("ready");
        } catch {
            setPhase("error");
            setMessage("사진을 읽지 못했어요. 모델을 받는 중이었다면 인터넷을 확인하고 다시 골라 주세요.");
        }
    };

    const count = found?.candidates.length ?? 0;
    const chosen = selected.size;

    return (
        <PageShell className="space-y-6">
            <header className="space-y-2">
                <Heading level={1}>시험: 한 사진에서 여러 굿즈 찾기</Heading>
                <Text size="sm" tone="muted">
                    사진 한 장에 굿즈가 여러 개 있을 때, 기기 안의 오리기 모델로 물건 후보를 찾아 번호와 함께 보여 주고 등록할 것을
                    고르는 시안(#483)이에요. 몇 개든 찾아요. 못 찾았거나 잘못 찾은 것은 사진을 꾹 눌러서 더하고 지울 수 있어요.
                    사진은 기기 밖으로 나가지 않고 저장도 하지 않아요.
                </Text>
            </header>

            <Card padding="sm" className="space-y-4">
                <section className="space-y-2" aria-label="사진">
                    <Heading level={3} as="h2">
                        사진 고르기
                    </Heading>
                    <label className="sticker sticker-press bg-ink text-paper inline-flex h-10 cursor-pointer items-center rounded-full px-4 text-sm font-bold">
                        사진 고르기
                        <input type="file" accept="image/*" className="sr-only" onChange={onPick} disabled={phase === "running"} />
                    </label>
                    <Text size="xs" tone="muted">
                        처음에는 모델(약 {megabytes(FIRST_DOWNLOAD_BYTES)})을 받아요. 사진이 없으면 아래 견본 장면으로 나누기를 먼저 볼 수
                        있어요. 견본 장면은 모델 없이 도형으로 만든 것이에요.
                    </Text>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="견본 장면">
                        {SCENES.map((scene) => (
                            <Chip key={scene.id} onClick={() => showScene(scene.id)}>
                                {scene.title}
                            </Chip>
                        ))}
                    </div>
                    {phase === "running" && (
                        <Text size="sm" role="status">
                            물건을 찾는 중이에요…
                        </Text>
                    )}
                    {message && (
                        <Text size="xs" tone={phase === "error" ? "danger" : "muted"} role={phase === "error" ? "alert" : "status"}>
                            {message}
                        </Text>
                    )}
                </section>

                <section className="space-y-3" aria-label="찾는 방법">
                    <Heading level={3} as="h2">
                        찾는 방법
                    </Heading>
                    <label className="block space-y-1 text-[13px] font-bold">
                        <span>물건으로 보는 기준: {Math.round(threshold * 100)}%</span>
                        <input
                            type="range"
                            min={0.2}
                            max={0.85}
                            step={0.05}
                            value={threshold}
                            onChange={(e) => setThreshold(Number(e.target.value))}
                            className="w-full accent-[var(--color-ink)]"
                        />
                        <span className="block text-xs font-normal text-ink-soft">높이면 흐린 부분이 빠지고, 붙은 것이 갈라질 때가 있어요.</span>
                    </label>
                    <label className="block space-y-1 text-[13px] font-bold">
                        <span>붙은 것 나누기: {split === 0 ? "꺼짐" : `${split}칸`}</span>
                        <input
                            type="range"
                            min={0}
                            max={30}
                            step={2}
                            value={split}
                            onChange={(e) => setSplit(Number(e.target.value))}
                            className="w-full accent-[var(--color-ink)]"
                        />
                        <span className="block text-xs font-normal text-ink-soft">올리면 맞닿은 목이 좁은 것을 끊어서 둘로 나눠요. 너무 올리면 하나가 둘로 쪼개져요.</span>
                    </label>
                    {edited && (
                        <Text size="xs" tone="muted">
                            손으로 고친 것이 있어요. 아래 설정을 바꾸면 처음 찾은 결과로 다시 시작해서 고친 것이 지워져요.
                        </Text>
                    )}
                    <div className="space-y-1">
                        <p className="text-[13px] font-bold">작은 덩어리 거르기</p>
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="작은 덩어리 거르기">
                            {SMALL_CHOICES.map((choice) => (
                                <Chip key={choice.id} selected={small === choice.id} onClick={() => setSmall(choice.id)}>
                                    {choice.title}
                                </Chip>
                            ))}
                        </div>
                    </div>
                </section>
            </Card>

            {found && source ? (
                <section className="space-y-3" aria-label="찾은 물건">
                    <div className="flex items-end justify-between gap-3">
                        <Heading level={2}>
                            찾은 물건 {count}개
                        </Heading>
                        <Chip selected={showOverlay} onClick={() => setShowOverlay((prev) => !prev)}>
                            색칠 보기
                        </Chip>
                    </div>
                    <Text size="xs" tone="muted" role="status">
                        {label} · 나누는 데 {result?.ms}ms{modelMs !== null ? ` · 모델이 읽는 데 ${modelMs}ms` : " · 모델 없이"}
                    </Text>

                    <div
                        data-testid="photo-surface"
                        className="sticker relative w-full select-none overflow-hidden rounded-nemo bg-sand"
                        style={{
                            aspectRatio: `${source.width} / ${source.height}`,
                            // 스크롤과 두 손가락 확대는 그대로 두고, 빠르게 두 번 눌러 확대되는 것만 막는다
                            touchAction: "manipulation",
                            WebkitUserSelect: "none",
                            WebkitTouchCallout: "none",
                            WebkitTapHighlightColor: "transparent",
                        }}
                        onPointerDown={(event) => {
                            if (event.button !== 0) return;
                            suppressClick.current = false;
                            const rect = event.currentTarget.getBoundingClientRect();
                            spot.current = {
                                x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
                                y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
                            };
                            press.down(event.pointerId, event.clientX, event.clientY);
                        }}
                        onPointerMove={(event) => press.move(event.pointerId, event.clientX, event.clientY)}
                        onPointerUp={(event) => press.up(event.pointerId)}
                        onPointerCancel={() => press.cancel()}
                        onContextMenu={(event) => event.preventDefault()}
                    >
                        <canvas ref={photoRef} className="absolute inset-0 h-full w-full" aria-hidden />
                        <canvas ref={overlayRef} className={cn("absolute inset-0 h-full w-full", !showOverlay && "hidden")} aria-hidden />
                        {found.candidates.map((candidate) => (
                            <button
                                key={candidate.id}
                                type="button"
                                aria-pressed={selected.has(candidate.id)}
                                aria-label={`${numberOf.get(candidate.id)}번 물건 ${selected.has(candidate.id) ? "고름" : "뺌"}`}
                                onClick={() => toggle(candidate.id)}
                                className={cn(
                                    "sticker absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-sm font-bold",
                                    selected.has(candidate.id) ? "bg-ink text-paper" : "bg-paper text-ink line-through",
                                )}
                                style={{ left: `${candidate.center.x * 100}%`, top: `${candidate.center.y * 100}%` }}
                            >
                                {numberOf.get(candidate.id)}
                            </button>
                        ))}
                        {(pressing ?? waiting) && (
                            <span
                                aria-hidden
                                // 누르는 중에는 차오르고, 찾는 동안에는 숨 쉬듯 움직인다. 고리가 다 차는 때가 '꾹'이다
                                key={pressing ? "pressing" : "waiting"}
                                className={`lift-ring ${pressing ? "" : "lift-wait"}`}
                                style={{
                                    left: `${(pressing ?? waiting)!.x * 100}%`,
                                    top: `${(pressing ?? waiting)!.y * 100}%`,
                                    animationDuration: pressing ? `${HOLD_MS}ms` : undefined,
                                }}
                            />
                        )}
                    </div>

                    <div className="space-y-2">
                        <Text size="xs" tone="muted">
                            못 찾았거나 잘못 찾은 것은 고칠 수 있어요. <strong>찾은 물건을 꾹 누르면 지우고</strong>,{" "}
                            <strong>빈 곳을 꾹 누르면 그 자리의 물건을 찾아 더해요.</strong> 번호는 짧게 눌러 켜고 꺼요.
                        </Text>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button variant="secondary" size="sm" disabled={history.length === 0} onClick={undo}>
                                되돌리기
                            </Button>
                            <Button variant="secondary" size="sm" disabled={!edited} onClick={resetEdits}>
                                고친 것 모두 지우기
                            </Button>
                        </div>
                        {note && (
                            <Text size="sm" weight="bold" role="status" data-testid="correction-note">
                                {note}
                            </Text>
                        )}
                    </div>

                    {count === 0 && (
                        <Card padding="sm">
                            <Text size="sm" weight="bold">
                                물건을 찾지 못했어요
                            </Text>
                            <Text size="xs" tone="muted">
                                기준을 낮추거나 작은 덩어리 거르기를 &lsquo;조금&rsquo;으로 바꿔 보세요. 사진의 물건을 꾹 눌러 직접 더할 수도 있어요.
                            </Text>
                        </Card>
                    )}
                    {count === 1 && (
                        <Card padding="sm">
                            <Text size="sm" weight="bold">
                                하나만 찾았어요
                            </Text>
                            <Text size="xs" tone="muted">
                                앱에서는 고르는 창 없이 지금처럼 한 개로 등록돼요. 더 있는데 못 찾은 것이면 그 물건을 꾹 눌러 더하고, 붙어 있어서 하나로 보인 것이면 &lsquo;붙은 것 나누기&rsquo;를 올려 보세요.
                            </Text>
                        </Card>
                    )}

                    {count >= 2 && (
                        <Card padding="sm" className="space-y-3">
                            <div className="space-y-0.5">
                                <Heading level={3} as="h2">
                                    이 중 어떤 굿즈를 등록할까요?
                                </Heading>
                                <Text size="xs" tone="muted">
                                    찾은 것을 모두 골라 두었어요. 빼고 싶은 것만 눌러서 꺼 주세요.
                                </Text>
                            </div>
                            <ul className="grid grid-cols-3 gap-2">
                                {found.candidates.map((candidate) => {
                                    const on = selected.has(candidate.id);
                                    return (
                                        <li key={candidate.id} className="flex flex-col gap-1">
                                            <button
                                                type="button"
                                                aria-pressed={on}
                                                onClick={() => toggle(candidate.id)}
                                                className={cn(
                                                    "sticker sticker-press flex h-full w-full flex-col items-center gap-1 rounded-nemo p-2 text-center",
                                                    on ? "bg-paper" : "bg-sand opacity-60",
                                                )}
                                                style={{ borderColor: on ? cssColorOf(candidate.id) : undefined }}
                                            >
                                                <span className="flex h-24 w-full items-center justify-center">
                                                    <CutoutThumb source={source} found={found} candidate={candidate} />
                                                </span>
                                                <span className="text-[12px] font-bold">
                                                    {on ? "✓" : "–"} {numberOf.get(candidate.id)}번
                                                </span>
                                                {candidate.atEdge && (
                                                    <span className="text-[11px] text-ink-soft">사진 끝에 걸려 있어요</span>
                                                )}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => remove(candidate)}
                                                className="text-[12px] font-bold text-ink-soft underline underline-offset-4"
                                            >
                                                지우기
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                            <div className="flex flex-wrap items-center gap-2">
                                <Button variant="secondary" size="sm" onClick={() => setOff(new Set())}>
                                    모두 고르기
                                </Button>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => setOff(new Set(found.candidates.map((c) => c.id)))}
                                >
                                    모두 빼기
                                </Button>
                            </div>
                            <div className="space-y-1">
                                <Button fullWidth size="lg" disabled className="font-display text-lg">
                                    {chosen}개 등록 대기함에 담기
                                </Button>
                                <Text size="xs" tone="muted">
                                    시험 화면에서는 담지 않아요. 앱에 붙이면 이 단추가 고른 것을 한 번에 등록 대기함으로 보내요.
                                </Text>
                            </div>
                        </Card>
                    )}
                </section>
            ) : (
                phase !== "running" && (
                    <Text size="sm" tone="muted">
                        사진을 고르거나 견본 장면을 눌러 보세요.
                    </Text>
                )
            )}

            <Card padding="sm" className="space-y-1">
                <Heading level={3} as="h2">
                    이 시험 화면에서 보는 것
                </Heading>
                <ul className="list-disc space-y-1 pl-5 text-sm">
                    <li>한 시리즈를 나란히 놓고 찍은 사진에서 몇 개든(열 개가 넘어도) 모두 따로 찾아지는지</li>
                    <li>못 찾은 것·잘못 찾은 것을 꾹 눌러 더하고 지우는 것이 손에 익는지(처음 한 번 모델 약 {SAM_DOWNLOAD_MB}MB)</li>
                    <li>맞닿은 것·겹친 것을 얼마나 나누는지, 나누기를 올리면 하나가 둘로 쪼개지지 않는지</li>
                    <li>그림자·포장·바닥 무늬를 물건으로 잘못 세지 않는지</li>
                    <li>휴대폰에서 모델이 읽는 시간과 나누는 시간이 참을 만한지</li>
                </ul>
            </Card>
        </PageShell>
    );
}
