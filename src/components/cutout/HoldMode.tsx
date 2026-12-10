"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button, Text } from "@/components/common";
import { bySize, nextShape, pickLift, placeSticker, type Spot } from "@/lib/cutout/lift";
import { maskBox, type Mask } from "@/lib/cutout/mask";
import {
    SAM_DOWNLOAD_BYTES,
    SAM_DOWNLOAD_MB,
    embedImage,
    isSamReady,
    prepareSam,
    samFailureText,
    samStatus,
    segmentWithPoints,
    type SamEmbedding,
    type SamResult,
} from "@/lib/cutout/mobileSam";
import { stickerCanvas, toPngBlob } from "@/lib/cutout/render";
import { readEnv } from "@/lib/models/env";
import { decidePrefetch } from "@/lib/models/policy";

import { LiftSurface, type Lifted } from "./LiftSurface";
import { ModelGate, type GateState } from "./ModelGate";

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

/** 지금 떠오른 모양이 어느 후보에서 나왔는지 — '더 작게·더 크게'에 쓴다 */
interface Found {
    spot: Spot;
    result: SamResult;
    /** 후보 번호를 작은 것부터 */
    order: number[];
    index: number;
}

interface HoldModeProps {
    source: HTMLCanvasElement;
    /** 지금 저장돼 있는 모양 — 아직 누르지 않았으면 이것을 떠오른 모습으로 보여 준다 */
    stored: Mask | null;
    /** 꾹 눌러 오린 모양(아직 저장하지 않음) */
    candidate: Mask | null;
    onCandidate: (mask: Mask | null) => void;
}

/**
 * 꾹 눌러 오리기(#462) — 아이폰의 스티커 만들기처럼 물건을 꾹 누르면 그 물건만 떠오른다. 누끼 창의 기본 방법이다.
 * 사진은 창을 열자마자 읽어 둔다(몇 초) — 누른 뒤에는 바로 떠오르게. 일부만 잡히면 '더 크게', 넘치면 '더 작게'.
 * 모델 파일(약 43MB)은 대개 뒤에서 미리 받아 둔다(#465). 아직 없으면 Wi-Fi 에서는 바로 받고, 아니면 사용자가 누를 때만 받는다.
 */
export function HoldMode({ source, stored, candidate, onCandidate }: HoldModeProps) {
    const [phase, setPhase] = useState<Phase>({ kind: "checking" });
    const [found, setFound] = useState<Found | null>(null);
    /** 모양을 내고 있는 자리 */
    const [waiting, setWaiting] = useState<Spot | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [sticker, setSticker] = useState<Lifted | null>(null);
    /** 가장 마지막에 시작한 일의 번호. 늦게 끝난 예전 일의 결과는 버린다 */
    const turn = useRef(0);
    const stickerKey = useRef(0);
    const mounted = useRef(true);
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
            try {
                await embeddingOf(source);
                if (!cancelled()) setPhase({ kind: "ready" });
            } catch (error) {
                if (!cancelled()) setPhase({ kind: "failed", text: samFailureText(error), retry: "read" });
            }
        },
        [source],
    );

    /** 모델을 받는다. 이미 받는 중이면(뒤에서 미리 받는 것 포함) 그 진행을 이어서 본다. 끝나면 사진을 읽는다 */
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

    // 창을 열면: 받아 둔 기기는 바로 사진을 읽는다. 없으면 Wi-Fi 에서는 묻지 않고 받고, 아니면 크기를 알리고 누를 때까지 기다린다
    useEffect(() => {
        let cancelled = false;
        const isCancelled = () => cancelled;
        void (async () => {
            if (samStatus() === "loading") return download(isCancelled);
            if (await isSamReady()) return readPhoto(isCancelled);
            const wifi = decidePrefetch(await readEnv(), SAM_DOWNLOAD_BYTES).run;
            if (cancelled) return;
            if (wifi) return download(isCancelled);
            setPhase({ kind: "ask" });
        })();
        return () => {
            cancelled = true;
        };
    }, [download, readPhoto]);

    // 단계가 바뀌면 지난 단계에서 눌러서 뜬 안내("먼저 받아 주세요" 등)는 거둔다
    useEffect(() => {
        setMessage(null);
    }, [phase.kind]);

    // 바깥에서 모양을 지웠으면(다시 하기) '더 작게·더 크게'도 거둔다
    useEffect(() => {
        if (candidate === null) setFound(null);
    }, [candidate]);

    // 보여 줄 모양(방금 오린 것, 없으면 저장돼 있는 것)을 스티커 그림으로
    const shown = candidate ?? stored;
    useEffect(() => {
        const canvas = shown ? stickerCanvas(source, shown) : null;
        const box = shown ? maskBox(shown) : null;
        if (!canvas || !box) {
            setSticker(null);
            return;
        }
        let alive = true;
        let url: string | null = null;
        void toPngBlob(canvas)
            .then((blob) => {
                if (!alive) return;
                url = URL.createObjectURL(blob);
                stickerKey.current += 1;
                setSticker({ key: stickerKey.current, url, place: placeSticker(box, canvas, source) });
            })
            .catch(() => {
                if (alive) setSticker(null);
            });
        return () => {
            alive = false;
            if (url) URL.revokeObjectURL(url);
        };
    }, [shown, source]);

    const hold = async (spot: Spot) => {
        if (phase.kind !== "ready" && phase.kind !== "reading") {
            setMessage(
                phase.kind === "ask" || phase.kind === "failed"
                    ? "먼저 위의 버튼을 눌러 파일을 받아 주세요."
                    : "아직 준비하는 중이에요. 조금 뒤에 다시 눌러 주세요.",
            );
            return;
        }
        turn.current += 1;
        const mine = turn.current;
        navigator.vibrate?.(15);
        setMessage(null);
        setWaiting(spot);
        try {
            // 아직 사진을 읽는 중이면 다 읽을 때까지 기다렸다가 이어서 한다
            const result = await segmentWithPoints(await embeddingOf(source), [{ ...spot, label: 1 }]);
            if (!mounted.current || turn.current !== mine) return;
            const picked = pickLift(result.candidates, result.ious, spot);
            if (!picked) {
                setMessage("여기에서는 물건을 찾지 못했어요. 물건 위를 꾹 눌러 주세요.");
                return;
            }
            setFound({ spot, result, order: bySize(result.candidates), index: picked.index });
            onCandidate(picked.mask);
        } catch (error) {
            if (mounted.current && turn.current === mine) setMessage(samFailureText(error));
        } finally {
            if (mounted.current && turn.current === mine) setWaiting(null);
        }
    };

    /** 짧게 눌렀다 떼면 방금 오린 것을 내려놓는다 */
    const tap = () => {
        if (!candidate) {
            setMessage("짧게 누르지 말고 꾹 눌러 주세요.");
            return;
        }
        turn.current += 1;
        setWaiting(null);
        setMessage(null);
        onCandidate(null);
    };

    const resize = (step: 1 | -1) => {
        if (!found) return;
        const next = nextShape(found.result.candidates, found.order, found.index, step, found.spot);
        if (!next) {
            setMessage(step === 1 ? "이보다 크게 잡은 모양은 없어요." : "이보다 작게 잡은 모양은 없어요.");
            return;
        }
        setMessage(null);
        setFound({ ...found, index: next.index });
        onCandidate(next.mask);
    };

    const gate: GateState | null =
        phase.kind === "ask"
            ? { kind: "ask" }
            : phase.kind === "downloading"
              ? phase
              : phase.kind === "failed"
                ? { kind: "failed", text: phase.text }
                : null;

    const status = waiting
        ? phase.kind === "reading"
            ? "사진을 읽는 중이에요. 다 읽으면 바로 떠올라요."
            : "떠올리는 중이에요…"
        : phase.kind === "checking"
          ? "준비하는 중이에요…"
          : phase.kind === "reading"
            ? "사진을 읽는 중이에요…"
            : phase.kind !== "ready"
              ? null
              : candidate
                ? "좋으면 '저장'을 눌러요. 다른 물건은 다시 꾹 누르면 돼요."
                : stored
                  ? "지금 오린 모양이에요. 바꾸려면 물건을 꾹 눌러 주세요."
                  : "오리고 싶은 물건을 꾹 눌러 주세요.";

    return (
        <div className="space-y-2">
            {gate && (
                <ModelGate
                    state={gate}
                    title={`꾹 눌러 오리려면 처음 한 번 약 ${SAM_DOWNLOAD_MB}MB를 받아요.`}
                    note="한 번 받으면 다시 받지 않아요. 모바일 데이터라면 Wi-Fi에서 받는 것을 권해요. 받지 않으려면 아래의 다른 방법으로 오려 주세요."
                    actionLabel="받고 시작하기"
                    onStart={() => {
                        const gone = () => !mounted.current;
                        // 사진을 읽다 멈췄으면 모델은 이미 받았으니 읽기부터, 아니면 받기부터 다시 한다
                        void (phase.kind === "failed" && phase.retry === "read" ? readPhoto(gone) : download(gone));
                    }}
                />
            )}
            <LiftSurface
                source={source}
                lifted={waiting ? null : sticker}
                waiting={waiting}
                onHold={(spot) => void hold(spot)}
                onTap={tap}
            />
            {(message || status) && (
                <Text size="sm" role="status" className="break-keep text-center">
                    {message ?? status}
                </Text>
            )}
            {found && candidate && !waiting && (
                <div className="flex justify-center gap-2">
                    <Button size="sm" variant="ghost" onClick={() => resize(-1)}>
                        더 작게
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => resize(1)}>
                        더 크게
                    </Button>
                </div>
            )}
        </div>
    );
}
