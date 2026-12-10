"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

import type { Mask } from "@/lib/cutout/mask";
import type { SamPoint } from "@/lib/cutout/mobileSam";
import { overlayCanvas } from "@/lib/cutout/render";
import { COLOR_TOKENS } from "@/lib/designTokens/colors";

/** 캔버스에는 토큰 이름을 쓸 수 없어 값을 가져온다 */
const { ink: INK, paper: PAPER } = COLOR_TOKENS;

/** 누른 곳에서 이만큼(화면 px)보다 많이 움직였으면 누른 것이 아니라 스크롤하려던 것이다 */
const TAP_SLOP = 10;

interface TapSurfaceProps {
    /** 사진(긴 변 WORK_EDGE 로 줄인 것) */
    source: HTMLCanvasElement;
    /** 물건으로 본 곳을 먹색으로 덮어 보여 준다. 사진과 크기가 같아야 한다 */
    mask: Mask | null;
    /** 지금까지 누른 점 — 물건(+)과 빼기(−)를 모양으로 구별한다. 색만으로 구별하지 않는다 */
    points: readonly SamPoint[];
    /** 눌렀을 때 — 좌표는 0~1 */
    onTap: (point: { x: number; y: number }) => void;
    disabled?: boolean;
    label: string;
}

/**
 * 사진을 눌러서 오리는 면(#386). 손가락을 떼는 순간에 누른 것으로 치고, 많이 움직였으면 무시한다 —
 * 창 안에서 스크롤하려고 사진을 쓸어도 점이 찍히지 않게. 그리는 면(LassoSurface)과 달리 스크롤을 막지 않는다.
 */
export function TapSurface({ source, mask, points, onTap, disabled = false, label }: TapSurfaceProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const pressed = useRef<{ id: number; x: number; y: number } | null>(null);
    const overlay = useMemo(() => (mask ? overlayCanvas(mask) : null), [mask]);

    const paint = useCallback(() => {
        const canvas = canvasRef.current;
        const context = canvas?.getContext("2d");
        if (!canvas || !context) return;
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(source, 0, 0);
        if (overlay) context.drawImage(overlay, 0, 0);

        const radius = Math.max(9, Math.round(canvas.width * 0.016));
        context.lineWidth = Math.max(2, Math.round(radius * 0.25));
        context.lineCap = "round";
        for (const point of points) {
            const x = point.x * canvas.width;
            const y = point.y * canvas.height;
            const keep = point.label === 1;
            context.beginPath();
            context.arc(x, y, radius, 0, Math.PI * 2);
            context.fillStyle = keep ? PAPER : INK;
            context.fill();
            context.strokeStyle = INK;
            context.stroke();
            // 물건은 + , 빼기는 − : 색을 못 알아봐도 구별된다
            const arm = radius * 0.55;
            context.strokeStyle = keep ? INK : PAPER;
            context.beginPath();
            context.moveTo(x - arm, y);
            context.lineTo(x + arm, y);
            if (keep) {
                context.moveTo(x, y - arm);
                context.lineTo(x, y + arm);
            }
            context.stroke();
        }
    }, [source, overlay, points]);

    useEffect(paint, [paint]);

    const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (disabled) return;
        pressed.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };

    const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
        const start = pressed.current;
        pressed.current = null;
        if (!start || disabled || start.id !== event.pointerId) return;
        if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_SLOP) return;
        const rect = event.currentTarget.getBoundingClientRect();
        onTap({
            x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
            y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
        });
    };

    return (
        <canvas
            ref={canvasRef}
            width={source.width}
            height={source.height}
            role="img"
            aria-label={label}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
                pressed.current = null;
            }}
            className="mx-auto block h-auto w-full rounded-nemo border border-line bg-cream"
            // 세로로 긴 사진이 창을 넘지 않게 너비로 줄인다 — 높이를 자르면 비율이 깨져 누른 자리가 어긋난다.
            // manipulation: 빠르게 두 번 눌러도 화면이 확대되지 않는다(스크롤과 두 손가락 확대는 그대로)
            style={{
                maxWidth: `calc(45vh * ${source.width / source.height})`,
                touchAction: "manipulation",
                cursor: disabled ? "wait" : "crosshair",
            }}
        />
    );
}
