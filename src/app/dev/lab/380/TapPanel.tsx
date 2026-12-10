"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Button, Card, Text } from "@/components/common";
import type { Mask } from "@/lib/cutout/mask";
import {
    SAM_DOWNLOAD_BYTES,
    embedImage,
    prepareSam,
    segmentWithPoints,
    type SamEmbedding,
    type SamPoint,
    type SamResult,
} from "@/lib/cutout/mobileSam";
import { overlayCanvas } from "@/lib/cutout/render";

interface TapPanelProps {
    itemId: string;
    source: HTMLCanvasElement;
    /** "정답으로 쓰기"를 눌렀을 때 — 고른 모양을 0/1 로 굳혀 넘긴다 */
    onUse: (mask: Mask) => void;
    onClose: () => void;
}

const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(0);
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}초`;
const DOT = { 1: "#1f9d55", 0: "#d64545" } as const;

/**
 * 사진을 눌러서 오리는 패널(#380) — MobileSAM. 앱에는 누끼 창의 '꾹 눌러 오리기'로 붙었다(#386·#462, src/components/cutout/HoldMode.tsx).
 * 여기서는 정답 모양을 만드는 데 쓴다.
 * 사진마다 인코더를 한 번만 돌리고(느림), 누를 때마다 디코더만 돈다(빠름). 후보는 부분 → 전체 순서로 네 개까지 나온다.
 */
export function TapPanel({ itemId, source, onUse, onClose }: TapPanelProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const embedded = useRef<SamEmbedding | null>(null);
    const [message, setMessage] = useState("모델을 준비하는 중…");
    const [ready, setReady] = useState(false);
    const [busy, setBusy] = useState(false);
    const [points, setPoints] = useState<SamPoint[]>([]);
    const [result, setResult] = useState<SamResult | null>(null);
    const [chosen, setChosen] = useState(0);
    const [label, setLabel] = useState<0 | 1>(1);
    const [used, setUsed] = useState(false);

    // 모델을 받고 사진을 한 번 읽는다
    useEffect(() => {
        let cancelled = false;
        embedded.current = null;
        setReady(false);
        setPoints([]);
        setResult(null);
        void (async () => {
            try {
                await prepareSam((loaded, total) => {
                    if (!cancelled)
                        setMessage(
                            `모델을 받는 중 ${Math.round((loaded / total) * 100)}% (처음 한 번 약 ${megabytes(SAM_DOWNLOAD_BYTES)}MB)`,
                        );
                });
                if (!cancelled) setMessage("사진을 읽는 중… (몇 초 걸려요)");
                const found = await embedImage(source);
                if (cancelled) return;
                embedded.current = found;
                setReady(true);
                setMessage(`사진을 읽었어요(${seconds(found.ms)}). 물건을 눌러 보세요.`);
            } catch (error) {
                if (!cancelled) setMessage(`멈췄어요: ${error instanceof Error ? error.message : String(error)}`);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [source]);

    const mask = result?.candidates[chosen] ?? null;
    const overlay = useMemo(() => (mask ? overlayCanvas(mask) : null), [mask]);

    // 사진, 고른 모양, 누른 점을 그린다
    useEffect(() => {
        const canvas = canvasRef.current;
        const context = canvas?.getContext("2d");
        if (!canvas || !context) return;
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(source, 0, 0);
        if (overlay) context.drawImage(overlay, 0, 0);
        const radius = Math.max(6, canvas.width * 0.012);
        for (const point of points) {
            context.beginPath();
            context.arc(point.x * canvas.width, point.y * canvas.height, radius, 0, Math.PI * 2);
            context.fillStyle = DOT[point.label];
            context.fill();
            context.lineWidth = 2;
            context.strokeStyle = "#ffffff";
            context.stroke();
        }
    }, [source, overlay, points]);

    const press = async (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (!ready || busy || !embedded.current) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const next: SamPoint[] = [
            ...points,
            {
                x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
                y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
                label,
            },
        ];
        setPoints(next);
        setBusy(true);
        try {
            const found = await segmentWithPoints(embedded.current, next);
            setResult(found);
            setChosen(found.chosen);
            setMessage(
                `모양을 냈어요(${seconds(found.ms)}). 후보 ${found.candidates.length}개 중 ${found.chosen + 1}번(가장 큰 것)을 보여 줘요.`,
            );
        } catch (error) {
            setMessage(`멈췄어요: ${error instanceof Error ? error.message : String(error)}`);
        } finally {
            setBusy(false);
        }
    };

    const reset = () => {
        setPoints([]);
        setResult(null);
        setUsed(false);
    };

    return (
        <Card className="space-y-3" data-testid="tap-panel">
            <Text size="sm" weight="bold">
                눌러서 오리기 · {itemId} (MobileSAM)
            </Text>
            <Text size="sm">
                물건 위를 누르면 그 물건이 오려져요. 모자라면 더 누르고, 넘치면 &lsquo;빼기&rsquo;로 바꿔 넘친 곳을
                눌러요.
            </Text>
            <canvas
                ref={canvasRef}
                width={source.width}
                height={source.height}
                role="img"
                aria-label="눌러서 오리기"
                onPointerDown={(event) => void press(event)}
                className="mx-auto block h-auto w-full rounded-nemo border border-line bg-cream"
                style={{
                    maxWidth: `calc(45vh * ${source.width / source.height})`,
                    cursor: ready ? "crosshair" : "wait",
                }}
            />
            <Text size="sm" role="status">
                {busy ? "모양을 내는 중…" : message}
            </Text>
            <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant={label === 1 ? "primary" : "ghost"} onClick={() => setLabel(1)}>
                    물건 누르기
                </Button>
                <Button size="sm" variant={label === 0 ? "primary" : "ghost"} onClick={() => setLabel(0)}>
                    빼기
                </Button>
                <Button size="sm" variant="ghost" onClick={reset} disabled={points.length === 0}>
                    점 지우기
                </Button>
            </div>
            {result && (
                <div className="flex flex-wrap items-center gap-2" aria-label="후보">
                    {result.candidates.map((_, index) => (
                        <Button
                            key={index}
                            size="sm"
                            variant={index === chosen ? "primary" : "ghost"}
                            onClick={() => setChosen(index)}
                        >
                            후보 {index + 1}
                            {index === result.chosen ? " (전체)" : ""} · {(result.ious[index] * 100).toFixed(0)}
                        </Button>
                    ))}
                </div>
            )}
            <div className="flex flex-wrap gap-2">
                <Button
                    onClick={() => {
                        if (!mask) return;
                        onUse({ ...mask, data: mask.data.map((value) => (value >= 0.5 ? 1 : 0)) });
                        setUsed(true);
                    }}
                    disabled={!mask}
                >
                    이 모양을 정답으로 쓰기
                </Button>
                <Button variant="ghost" onClick={onClose}>
                    닫기
                </Button>
            </div>
            {used && (
                <Text size="xs" role="status">
                    정답으로 썼어요. &lsquo;시험 시작&rsquo;을 다시 누르면 이 사진에 점수가 나와요. 다만 MobileSAM으로
                    만든 정답은 MobileSAM 점수를 높게 만들어요. 방법을 견줄 때는 손으로 그린 정답을 쓰세요.
                </Text>
            )}
        </Card>
    );
}
