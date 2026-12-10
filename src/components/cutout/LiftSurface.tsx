"use client";

import { useEffect, useRef, useState } from "react";

import type { Spot } from "@/lib/cutout/lift";
import { HOLD_MS, createLongPress } from "@/lib/cutout/longPress";

export interface Lifted {
    /** 새로 떠오를 때마다 바뀐다 — 움직임을 처음부터 다시 돌린다 */
    key: number;
    /** 스티커 그림 주소 */
    url: string;
    /** 사진 너비·높이에 대한 비율 */
    place: { left: number; top: number; width: number; height: number };
}

interface LiftSurfaceProps {
    source: HTMLCanvasElement;
    lifted: Lifted | null;
    /** 모양을 내고 있는 자리. 그 자리에 기다리는 표시를 둔다 */
    waiting: Spot | null;
    onHold: (spot: Spot) => void;
    /** 짧게 눌렀다 뗐다 */
    onTap: () => void;
}

const percent = (value: number) => `${value * 100}%`;

/**
 * 꾹 눌러 오리는 사진 면(#462). 꾹 누르면 `onHold` 를 부르고, 떠오른 물건은 어두워진 사진 위에 얹어 보여 준다.
 * 움직임은 globals.css 의 `.lift-*` 에 있다.
 * 휴대폰의 길게 누르기 메뉴·글자 선택이 끼어들지 않게 막는다. 쓸어 넘기면(스크롤) 아무 일도 하지 않는다.
 */
export function LiftSurface({ source, lifted, waiting, onHold, onTap }: LiftSurfaceProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    /** 지금 누르고 있는 자리 */
    const [pressing, setPressing] = useState<Spot | null>(null);
    const spot = useRef<Spot>({ x: 0.5, y: 0.5 });
    const handlers = useRef({ onHold, onTap });
    useEffect(() => {
        handlers.current = { onHold, onTap };
    });

    const [press] = useState(() =>
        createLongPress({
            onStart: () => setPressing(spot.current),
            onHold: () => {
                setPressing(null);
                handlers.current.onHold(spot.current);
            },
            onEnd: (reason) => {
                setPressing(null);
                if (reason === "tap") handlers.current.onTap();
            },
        }),
    );
    useEffect(() => () => press.cancel(), [press]);

    useEffect(() => {
        const canvas = canvasRef.current;
        canvas?.getContext("2d")?.drawImage(source, 0, 0);
    }, [source]);

    const spotOf = (event: React.PointerEvent<HTMLDivElement>): Spot => {
        const rect = event.currentTarget.getBoundingClientRect();
        return {
            x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
            y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
        };
    };

    const mark = pressing ?? waiting;

    return (
        <div
            role="button"
            tabIndex={0}
            aria-label="사진. 물건을 꾹 누르면 오려져요. 키보드에서는 Enter 를 누르면 가운데 물건을 오려요."
            data-testid="lift-surface"
            onPointerDown={(event) => {
                if (event.button !== 0) return;
                spot.current = spotOf(event);
                press.down(event.pointerId, event.clientX, event.clientY);
            }}
            onPointerMove={(event) => press.move(event.pointerId, event.clientX, event.clientY)}
            onPointerUp={(event) => press.up(event.pointerId)}
            onPointerCancel={() => press.cancel()}
            onContextMenu={(event) => event.preventDefault()}
            onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                onHold({ x: 0.5, y: 0.5 });
            }}
            className="relative mx-auto w-full cursor-pointer select-none"
            style={{
                // 창 안에서 아래의 버튼까지 보이게 높이를 줄인다 — 너비로 줄여야 누른 자리가 어긋나지 않는다
                maxWidth: `calc(34vh * ${source.width / source.height})`,
                aspectRatio: `${source.width} / ${source.height}`,
                // manipulation: 스크롤과 두 손가락 확대는 그대로 두고, 빠르게 두 번 눌러 확대되는 것만 막는다
                touchAction: "manipulation",
                WebkitUserSelect: "none",
                WebkitTouchCallout: "none",
                WebkitTapHighlightColor: "transparent",
            }}
        >
            <canvas
                ref={canvasRef}
                width={source.width}
                height={source.height}
                className="pointer-events-none block h-full w-full rounded-nemo bg-cream"
            />
            <div
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-nemo bg-ink transition-opacity duration-300"
                style={{ opacity: lifted ? 0.6 : 0 }}
            />
            {lifted && (
                <div
                    key={lifted.key}
                    data-testid="lifted"
                    className="lift-pop pointer-events-none absolute"
                    style={{
                        left: percent(lifted.place.left),
                        top: percent(lifted.place.top),
                        width: percent(lifted.place.width),
                        height: percent(lifted.place.height),
                    }}
                >
                    {/* eslint-disable-next-line @next/next/no-img-element -- 기기에서 만든 blob 그림이다 */}
                    <img src={lifted.url} alt="떠오른 물건" draggable={false} className="block h-full w-full" />
                    <span
                        aria-hidden
                        className="lift-shine"
                        style={{ maskImage: `url(${lifted.url})`, WebkitMaskImage: `url(${lifted.url})` }}
                    />
                </div>
            )}
            {mark && (
                <span
                    aria-hidden
                    // 누르는 중에는 차오르고, 기다리는 동안에는 숨 쉬듯 움직인다
                    key={pressing ? "pressing" : "waiting"}
                    className={`lift-ring ${pressing ? "" : "lift-wait"}`}
                    // 고리가 다 차는 때가 '꾹'으로 치는 때다
                    style={{
                        left: percent(mark.x),
                        top: percent(mark.y),
                        animationDuration: pressing ? `${HOLD_MS}ms` : undefined,
                    }}
                />
            )}
        </div>
    );
}
