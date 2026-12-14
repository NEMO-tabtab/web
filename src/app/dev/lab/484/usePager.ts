"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { poseToCss, type Box, type Variant } from "./layouts";
import { blendVelocity, dragPosition, isSettled, settleTarget, springFor, stepSpring, stretchOf } from "./spring";

/** 한 번 넘기는 동안 그림이 얼마나 부드럽게 그려졌는지 — 휴대폰에서 끊기는지 보려는 숫자 */
export interface PagerStats {
    frames: number;
    avgFps: number;
    /** 가장 오래 걸린 한 프레임(ms) */
    worstMs: number;
}

export interface PagerOptions {
    variant: Variant;
    count: number;
    /** 쫀득함 0~100 */
    chew: number;
    /** 움직임 줄이기. 켜면 손을 떼는 순간 바로 붙고 늘어나지 않는다 */
    reduced: boolean;
    onStats?: (stats: PagerStats) => void;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * 끌기와 스프링으로 카드를 넘기는 움직임을 모든 시안에 똑같이 해 준다. 카드의 위치는 프레임마다 React 를 거치지 않고
 * 카드 요소의 style 을 바로 고친다 — 휴대폰에서 끊기지 않게 하려는 것이다.
 * 손을 뗐을 때 어느 카드에 붙을지와 스프링의 모양은 `spring.ts`, 카드가 어디에 어떻게 놓이는지는 `layouts.ts` 가 정한다.
 */
export function usePager({ variant, count, chew, reduced, onStats }: PagerOptions) {
    const stageRef = useRef<HTMLDivElement>(null);
    const cardRefs = useRef<(HTMLElement | null)[]>([]);
    const [index, setIndex] = useState(0);
    const [box, setBox] = useState<Box>({ width: 0, height: 0 });

    const live = useRef({
        pos: 0,
        vel: 0,
        target: 0,
        dragging: false,
        startPos: 0,
        startIndex: 0,
        startPoint: 0,
        lastPoint: 0,
        lastTime: 0,
        raf: 0,
        lastFrame: 0,
        frameMs: [] as number[],
        box: { width: 0, height: 0 } as Box,
    });
    // 이벤트와 프레임 안에서 최신 값을 읽으려고 ref 에 담아 둔다
    const latest = useRef({ variant, count, chew, reduced, onStats });
    useLayoutEffect(() => {
        latest.current = { variant, count, chew, reduced, onStats };
    });

    const paint = useCallback(() => {
        const s = live.current;
        const { variant: current, chew: amount, reduced: calm } = latest.current;
        const stretch = calm ? 0 : stretchOf(s.vel, springFor(amount).jelly);
        cardRefs.current.forEach((el, i) => {
            if (!el) return;
            const css = poseToCss(current.pose(i - s.pos, s.box), current.axis, stretch);
            el.style.transform = css.transform;
            el.style.opacity = css.opacity;
            el.style.zIndex = css.zIndex;
            el.style.visibility = css.visibility;
        });
    }, []);

    const finish = useCallback(() => {
        const s = live.current;
        const times = s.frameMs;
        s.frameMs = [];
        if (times.length < 3) return;
        const total = times.reduce((sum, ms) => sum + ms, 0);
        latest.current.onStats?.({
            frames: times.length,
            avgFps: Math.round((times.length / total) * 1000),
            worstMs: Math.round(Math.max(...times)),
        });
    }, []);

    const tick = useCallback(
        function frame(now: number) {
            const s = live.current;
            if (s.dragging) {
                s.raf = 0;
                return;
            }
            const ms = now - s.lastFrame;
            s.lastFrame = now;
            s.frameMs.push(ms);
            const next = stepSpring({ pos: s.pos, vel: s.vel }, s.target, springFor(latest.current.chew), ms / 1000);
            s.pos = next.pos;
            s.vel = next.vel;
            if (isSettled(next, s.target)) {
                s.pos = s.target;
                s.vel = 0;
                s.raf = 0;
                paint();
                finish();
                return;
            }
            paint();
            s.raf = requestAnimationFrame(frame);
        },
        [paint, finish],
    );

    const run = useCallback(() => {
        const s = live.current;
        if (s.raf) return;
        s.lastFrame = performance.now();
        s.frameMs = [];
        s.raf = requestAnimationFrame(tick);
    }, [tick]);

    /** 어느 카드에 붙을지 정해졌을 때 — 움직임 줄이기면 바로, 아니면 스프링으로 */
    const settle = useCallback(
        (target: number) => {
            const s = live.current;
            s.target = target;
            setIndex(target);
            if (latest.current.reduced) {
                s.pos = target;
                s.vel = 0;
                paint();
            } else {
                run();
            }
        },
        [paint, run],
    );

    const goTo = useCallback(
        (next: number) => {
            const last = Math.max(0, latest.current.count - 1);
            settle(clamp(next, 0, last));
        },
        [settle],
    );

    // 무대 크기를 잰다
    useEffect(() => {
        const stage = stageRef.current;
        if (!stage) return;
        const measure = () => {
            const next = { width: stage.clientWidth, height: stage.clientHeight };
            live.current.box = next;
            setBox(next);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(stage);
        return () => observer.disconnect();
    }, []);

    // 시안·물건 수·크기가 바뀌면 지금 카드에 맞춰 다시 놓는다
    useEffect(() => {
        const s = live.current;
        const last = Math.max(0, count - 1);
        const at = clamp(Math.round(s.pos), 0, last);
        s.pos = s.target = at;
        s.vel = 0;
        setIndex(at);
        paint();
    }, [variant, count, box, paint]);

    useEffect(
        () => () => {
            cancelAnimationFrame(live.current.raf);
            live.current.raf = 0;
        },
        [],
    );

    const point = (e: React.PointerEvent) => (variant.axis === "x" ? e.clientX : e.clientY);

    const handlers = {
        onPointerDown(e: React.PointerEvent<HTMLElement>) {
            if (count === 0 || (e.pointerType === "mouse" && e.button !== 0)) return;
            const s = live.current;
            cancelAnimationFrame(s.raf);
            s.raf = 0;
            s.dragging = true;
            s.startPos = s.pos;
            s.startIndex = clamp(Math.round(s.pos), 0, Math.max(0, count - 1));
            s.startPoint = s.lastPoint = point(e);
            s.lastTime = e.timeStamp;
            s.vel = 0;
            e.currentTarget.setPointerCapture(e.pointerId);
        },
        onPointerMove(e: React.PointerEvent<HTMLElement>) {
            const s = live.current;
            if (!s.dragging) return;
            const p = point(e);
            const pagePx = variant.pagePx(s.box);
            s.pos = dragPosition(s.startPos, p - s.startPoint, pagePx, count);
            const dt = (e.timeStamp - s.lastTime) / 1000;
            if (dt > 0 && pagePx > 0) s.vel = blendVelocity(s.vel, -((p - s.lastPoint) / pagePx) / dt);
            s.lastPoint = p;
            s.lastTime = e.timeStamp;
            paint();
        },
        onPointerUp(e: React.PointerEvent<HTMLElement>) {
            const s = live.current;
            if (!s.dragging) return;
            s.dragging = false;
            // 멈춘 채로 한참 있다 뗐으면 쳐서 넘기려는 것이 아니다
            if (e.timeStamp - s.lastTime > 90) s.vel = 0;
            settle(settleTarget({ pos: s.pos, vel: s.vel }, s.startIndex, count));
        },
        onKeyDown(e: React.KeyboardEvent<HTMLElement>) {
            const forward = variant.axis === "x" ? "ArrowRight" : "ArrowDown";
            const back = variant.axis === "x" ? "ArrowLeft" : "ArrowUp";
            if (e.key === forward) goTo(live.current.target + 1);
            else if (e.key === back) goTo(live.current.target - 1);
            else return;
            e.preventDefault();
        },
    };
    // 브라우저가 끌기를 가로채 취소해도 놓은 것과 똑같이 마무리한다
    const handlersWithCancel = { ...handlers, onPointerCancel: handlers.onPointerUp };

    return { stageRef, cardRefs, handlers: handlersWithCancel, index, goTo, box };
}
