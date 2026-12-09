"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button, Text } from "@/components/common";
import { coverage, type Mask } from "@/lib/cutout/mask";
import {
    SAM_DOWNLOAD_BYTES,
    SAM_DOWNLOAD_MB,
    embedImage,
    isSamReady,
    prepareSam,
    samCutoutMask,
    samFailureText,
    samStatus,
    segmentWithPoints,
    type SamEmbedding,
    type SamPoint,
    type SamResult,
} from "@/lib/cutout/mobileSam";

import { ModelGate, type GateState } from "./ModelGate";
import { TapSurface } from "./TapSurface";

/** 사진을 읽은 결과를 사진(캔버스)마다 한 번만 만든다 — 인코더는 느리다. 창 안에서 방법을 오가도 다시 읽지 않는다 */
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

type Phase =
    | { kind: "checking" }
    | { kind: "ask" }
    | { kind: "downloading"; loaded: number; total: number }
    | { kind: "reading" }
    | { kind: "ready" }
    /** retry: 어느 단계에서 멈췄는지 — 다시 해 보기가 그 단계부터 이어 간다 */
    | { kind: "failed"; text: string; retry: "download" | "read" };

interface TapModeProps {
    source: HTMLCanvasElement;
    /** 지금 저장돼 있는 모양 — 아직 누르지 않았으면 이것을 먹색으로 덮어 보여 준다 */
    stored: Mask | null;
    /** 눌러서 오린 모양(아직 저장하지 않음). 바깥에서 null 로 바꾸면 눌러 둔 점도 지운다 */
    candidate: Mask | null;
    onCandidate: (mask: Mask | null) => void;
}

/**
 * 눌러서 오리기(#380, #386) — MobileSAM. 사진을 한 번 읽은 뒤(몇 초) 물건을 누르면 그 물건이 오려진다.
 * 모자라면 더 누르고, 넘치면 '빼기'로 넘친 곳을 누른다. 모델 파일(약 43MB)은 설치 때 받지 않고, 이 방법을 처음 고른 사용자가
 * '받고 시작하기'를 누를 때만 받는다(결정 기록 0010). 한 번 받은 뒤에는 다시 묻지 않는다.
 */
export function TapMode({ source, stored, candidate, onCandidate }: TapModeProps) {
    const [phase, setPhase] = useState<Phase>({ kind: "checking" });
    const [points, setPoints] = useState<SamPoint[]>([]);
    const [result, setResult] = useState<SamResult | null>(null);
    const [chosen, setChosen] = useState(0);
    const [label, setLabel] = useState<0 | 1>(1);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const embedded = useRef<SamEmbedding | null>(null);
    const mounted = useRef(true);
    const onCandidateRef = useRef(onCandidate);
    useEffect(() => {
        onCandidateRef.current = onCandidate;
    });
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    /** 받아 둔 모델로 사진을 읽는다 */
    const readPhoto = useCallback(
        async (cancelled: () => boolean) => {
            setPhase({ kind: "reading" });
            embedded.current = null;
            try {
                const found = await embeddingOf(source);
                if (cancelled()) return;
                embedded.current = found;
                setPhase({ kind: "ready" });
            } catch (error) {
                if (!cancelled()) setPhase({ kind: "failed", text: samFailureText(error), retry: "read" });
            }
        },
        [source],
    );

    /** 모델을 받는다. 이미 받는 중이면 그 진행을 이어서 본다. 끝나면 사진을 읽는다 */
    const download = useCallback(
        async (cancelled: () => boolean) => {
            setPhase({ kind: "downloading", loaded: 0, total: SAM_DOWNLOAD_BYTES });
            try {
                await prepareSam((loaded, total) => {
                    if (!cancelled()) setPhase({ kind: "downloading", loaded, total });
                });
            } catch (error) {
                if (!cancelled()) setPhase({ kind: "failed", text: samFailureText(error), retry: "download" });
                return;
            }
            if (!cancelled()) await readPhoto(cancelled);
        },
        [readPhoto],
    );

    // 처음 고른 때: 받아 둔 기기면 바로 사진을 읽고, 아니면 크기를 알리고 사용자가 누를 때까지 기다린다
    useEffect(() => {
        let cancelled = false;
        const isCancelled = () => cancelled;
        void (async () => {
            if (samStatus() === "loading") return download(isCancelled);
            if (await isSamReady()) return readPhoto(isCancelled);
            if (!cancelled) setPhase({ kind: "ask" });
        })();
        return () => {
            cancelled = true;
        };
    }, [download, readPhoto]);

    // 바깥에서 모양을 지웠으면(다시 하기) 눌러 둔 점도 지운다
    useEffect(() => {
        if (candidate !== null) return;
        setPoints([]);
        setResult(null);
        setNotice(null);
    }, [candidate]);

    const apply = useCallback((found: SamResult, index: number) => {
        setResult(found);
        setChosen(index);
        onCandidateRef.current(samCutoutMask(found.candidates[index]));
    }, []);

    /**
     * 점들로 모양을 낸다. 누른 점은 바로 보여 주고, 모양을 내지 못하면 이전 점으로 되돌린다. 점이 없으면 모양을 지운다.
     */
    const segment = useCallback(
        async (next: SamPoint[], previous: SamPoint[]) => {
            const found = embedded.current;
            if (!found) return;
            setPoints(next);
            if (next.length === 0) {
                onCandidateRef.current(null);
                return;
            }
            setBusy(true);
            try {
                const out = await segmentWithPoints(found, next);
                if (!mounted.current) return;
                setNotice(null);
                apply(out, out.chosen);
            } catch {
                if (!mounted.current) return;
                setPoints(previous);
                setNotice("모양을 내지 못했어요. 다시 눌러 주세요.");
            } finally {
                if (mounted.current) setBusy(false);
            }
        },
        [apply],
    );

    const onTap = (point: { x: number; y: number }) => {
        if (phase.kind !== "ready" || busy) return;
        void segment([...points, { ...point, label }], points);
    };

    // 후보를 작은 것부터 큰 것까지 줄 세운다 — '더 작게·더 크게'로 오갈 수 있게
    const order = useMemo(() => {
        if (!result) return [];
        return result.candidates
            .map((mask, index) => ({ index, area: coverage(mask) }))
            .sort((a, b) => a.area - b.area)
            .map((entry) => entry.index);
    }, [result]);
    const position = order.indexOf(chosen);
    const step = (delta: -1 | 1) => {
        if (!result) return;
        const next = order[position + delta];
        if (next !== undefined) apply(result, next);
    };

    const ready = phase.kind === "ready";
    const gate: GateState | null =
        phase.kind === "ask"
            ? { kind: "ask" }
            : phase.kind === "downloading"
              ? phase
              : phase.kind === "failed"
                ? { kind: "failed", text: phase.text }
                : null;

    return (
        <div className="space-y-2">
            {gate && (
                <ModelGate
                    state={gate}
                    title={`눌러서 오리려면 처음 한 번 약 ${SAM_DOWNLOAD_MB}MB를 받아요.`}
                    note="한 번 받으면 다시 받지 않아요. 모바일 데이터라면 Wi-Fi에서 받는 것을 권해요. 받지 않고 쓰려면 '자동'이나 '그려서'를 고르세요."
                    actionLabel="받고 시작하기"
                    onStart={() => {
                        const gone = () => !mounted.current;
                        // 사진을 읽다 멈췄으면 모델은 이미 받았으니 읽기부터, 아니면 받기부터 다시 한다
                        void (phase.kind === "failed" && phase.retry === "read" ? readPhoto(gone) : download(gone));
                    }}
                />
            )}
            {(phase.kind === "checking" || phase.kind === "reading") && (
                <Text size="sm" tone="muted" role="status" className="break-keep">
                    {phase.kind === "reading" ? "사진을 읽고 있어요. 몇 초 걸려요." : "준비하는 중이에요…"}
                </Text>
            )}
            <TapSurface
                source={source}
                mask={candidate ?? stored}
                points={points}
                onTap={onTap}
                disabled={!ready || busy}
                label="눌러서 오릴 사진. 물건으로 본 곳은 먹색으로 덮여요."
            />
            {ready && (
                <>
                    <Text size="xs" tone="muted" role="status" className="break-keep">
                        {busy
                            ? "모양을 내는 중이에요…"
                            : points.length === 0
                              ? "사진을 읽었어요. 오리고 싶은 물건을 눌러 보세요."
                              : `누른 곳 ${points.length}개 · 모양이 모자라거나 넘치면 더 누르거나 '더 크게'·'더 작게'를 눌러 보세요.`}
                    </Text>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            size="sm"
                            variant={label === 1 ? "secondary" : "ghost"}
                            aria-pressed={label === 1}
                            onClick={() => setLabel(1)}
                        >
                            물건 누르기
                        </Button>
                        <Button
                            size="sm"
                            variant={label === 0 ? "secondary" : "ghost"}
                            aria-pressed={label === 0}
                            onClick={() => setLabel(0)}
                        >
                            빼기
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void segment(points.slice(0, -1), points)}
                            disabled={points.length === 0 || busy}
                        >
                            마지막 점 취소
                        </Button>
                    </div>
                    {result && order.length > 1 && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Button size="sm" variant="ghost" onClick={() => step(-1)} disabled={position <= 0 || busy}>
                                더 작게
                            </Button>
                            <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => step(1)}
                                disabled={position < 0 || position >= order.length - 1 || busy}
                            >
                                더 크게
                            </Button>
                            <span className="font-sans text-xs tabular-nums text-ink-soft">
                                모양 {position + 1}/{order.length}
                            </span>
                        </div>
                    )}
                </>
            )}
            {notice && (
                <Text size="xs" tone="danger" role="alert" className="break-keep">
                    {notice}
                </Text>
            )}
        </div>
    );
}
