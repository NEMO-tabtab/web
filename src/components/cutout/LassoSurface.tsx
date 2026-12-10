"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

import type { Point } from "@/lib/cutout/lasso";
import type { Mask } from "@/lib/cutout/mask";
import { overlayCanvas } from "@/lib/cutout/render";
import { COLOR_TOKENS } from "@/lib/designTokens/colors";

/** 캔버스에는 토큰 이름을 쓸 수 없어 값을 가져온다 */
const INK = COLOR_TOKENS.ink;

interface LassoSurfaceProps {
    /** 사진(긴 변 WORK_EDGE 로 줄인 것) */
    source: HTMLCanvasElement;
    /** 물건으로 본 곳을 먹색으로 덮어 보여 준다. 사진과 크기가 같아야 한다 */
    mask: Mask | null;
    /** 둘레를 다 그렸을 때 — 좌표는 0~1 */
    onLasso: (points: Point[]) => void;
    disabled?: boolean;
    label: string;
}

/**
 * 사진 위에 손가락으로 물건 둘레를 그리는 면(누끼 고치기, #263). 그리는 동안 화면이 스크롤되지 않게 touch-action 을 끈다.
 * 손가락 끌기는 Pointer Events 로 직접 만든다 — 라이브러리를 더하지 않는다(#211 과 같다).
 */
export function LassoSurface({ source, mask, onLasso, disabled = false, label }: LassoSurfaceProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const drawing = useRef<Point[] | null>(null);
    const overlay = useMemo(() => (mask ? overlayCanvas(mask) : null), [mask]);

    const paint = useCallback(() => {
        const canvas = canvasRef.current;
        const context = canvas?.getContext("2d");
        if (!canvas || !context) return;
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(source, 0, 0);
        if (overlay) context.drawImage(overlay, 0, 0);

        const points = drawing.current;
        if (!points || points.length < 2) return;
        const width = Math.max(3, Math.round(canvas.width * 0.01));
        context.strokeStyle = INK;
        context.lineWidth = width;
        context.lineCap = "round";
        context.lineJoin = "round";
        context.setLineDash([width * 2, width * 1.5]);
        context.beginPath();
        points.forEach((point, index) => {
            const x = point.x * canvas.width;
            const y = point.y * canvas.height;
            if (index === 0) context.moveTo(x, y);
            else context.lineTo(x, y);
        });
        context.stroke();
    }, [source, overlay]);

    useEffect(paint, [paint]);

    const pointOf = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
        const rect = event.currentTarget.getBoundingClientRect();
        return {
            x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
            y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
        };
    };

    const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (disabled) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drawing.current = [pointOf(event)];
    };

    const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
        const points = drawing.current;
        if (!points) return;
        const next = pointOf(event);
        const last = points[points.length - 1];
        // 너무 촘촘한 점은 버린다
        if (Math.hypot(next.x - last.x, next.y - last.y) < 0.004) return;
        points.push(next);
        paint();
    };

    const onPointerUp = () => {
        const points = drawing.current;
        drawing.current = null;
        if (points) onLasso(points);
        paint();
    };

    return (
        <canvas
            ref={canvasRef}
            width={source.width}
            height={source.height}
            role="img"
            aria-label={label}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="mx-auto block h-auto w-full rounded-nemo border border-line bg-cream"
            // 세로로 긴 사진이 창을 넘지 않게 너비로 줄인다 — 높이를 자르면 비율이 깨져 누른 자리가 어긋난다
            style={{
                maxWidth: `calc(45vh * ${source.width / source.height})`,
                touchAction: disabled ? "auto" : "none",
            }}
        />
    );
}
