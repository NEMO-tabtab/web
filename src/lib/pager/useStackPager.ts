"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { RECENT_CHEW, blendVelocity, dragPosition, isSettled, settleTarget, springFor, stepSpring, stretchOf } from "./spring";
import { pagePx, poseToCss, stackPose, type Box } from "./stack";

/** 이만큼(px) 움직이기 전에는 끌기인지 눌러서 여는 것인지 모른다. 그보다 적게 움직이고 떼면 카드를 누른 것이다 */
const DRAG_SLOP = 8;
/** 끌고 놓은 직후 이 시간(ms) 안에 오는 눌림은 카드를 여는 것이 아니다 */
const CLICK_GUARD_MS = 350;

const SPRING = springFor(RECENT_CHEW);
const JELLY = SPRING.jelly;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export interface StackPagerOptions {
    /** 카드 수 */
    count: number;
    /** 움직임 줄이기. 켜면 손을 떼는 순간 바로 붙고 늘어나지 않는다 */
    reduced: boolean;
}

/**
 * 끌기와 스프링으로 쌓인 카드를 넘기는 움직임(#484 시험 화면에서 고른 안, 앱에는 #526). 카드의 위치는 프레임마다 React 를
 * 거치지 않고 카드 요소의 style 을 바로 고친다 — 휴대폰에서 끊기지 않게 하려는 것이다.
 * 손을 뗐을 때 어느 카드에 붙을지와 스프링의 모양은 `spring.ts`, 카드가 어디에 어떻게 놓이는지는 `stack.ts` 가 정한다.
 *
 * 카드 안에 링크가 있으므로 눌러서 여는 것과 끌어 넘기는 것을 나눈다. 끌기로 정해지기 전(8px 안)에는 포인터를 붙잡지
 * 않아서 눌림이 그대로 링크에 닿고, 끌기로 정해진 뒤에 놓으면 카드가 열리지 않는다.
 */
export function useStackPager({ count, reduced }: StackPagerOptions) {
    const stageRef = useRef<HTMLDivElement>(null);
    const cardRefs = useRef<(HTMLElement | null)[]>([]);
    const [index, setIndex] = useState(0);
    const [box, setBox] = useState<Box>({ width: 0, height: 0 });

    const live = useRef({
        /** 맨 위 카드의 위치(몇 번째 카드인가, 실수) */
        pos: 0,
        vel: 0,
        target: 0,
        /** 손가락이 눌려 있지만 끌기인지는 아직 모른다 */
        pressed: false,
        dragging: false,
        pointerId: -1,
        downX: 0,
        downY: 0,
        startPos: 0,
        startIndex: 0,
        startPoint: 0,
        lastPoint: 0,
        lastTime: 0,
        /** 마지막으로 끌기를 마친 때(performance.now). 그 직후의 눌림을 막는 데 쓴다 */
        draggedAt: -Infinity,
        raf: 0,
        lastFrame: 0,
        box: { width: 0, height: 0 } as Box,
    });
    // 이벤트와 프레임 안에서 최신 값을 읽으려고 ref 에 담아 둔다
    const latest = useRef({ count, reduced });
    useLayoutEffect(() => {
        latest.current = { count, reduced };
    });

    const paint = useCallback(() => {
        const s = live.current;
        const stretch = latest.current.reduced ? 0 : stretchOf(s.vel, JELLY);
        cardRefs.current.forEach((el, i) => {
            if (!el) return;
            const css = poseToCss(stackPose(i - s.pos, s.box), stretch);
            el.style.transform = css.transform;
            el.style.opacity = css.opacity;
            el.style.zIndex = css.zIndex;
            el.style.visibility = css.visibility;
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
            const next = stepSpring({ pos: s.pos, vel: s.vel }, s.target, SPRING, ms / 1000);
            s.pos = next.pos;
            s.vel = next.vel;
            if (isSettled(next, s.target)) {
                s.pos = s.target;
                s.vel = 0;
                s.raf = 0;
                paint();
                return;
            }
            paint();
            s.raf = requestAnimationFrame(frame);
        },
        [paint],
    );

    const run = useCallback(() => {
        const s = live.current;
        if (s.raf) return;
        s.lastFrame = performance.now();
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

    // 무대 크기를 잰다. 첫 그리기 전에 재서, 카드가 한 번 엉뚱한 자리에 보이는 일이 없게 한다
    useLayoutEffect(() => {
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

    // 카드 수나 무대 크기가 바뀌면 지금 카드에 맞춰 다시 놓는다
    useLayoutEffect(() => {
        const s = live.current;
        const last = Math.max(0, count - 1);
        const at = clamp(Math.round(s.pos), 0, last);
        s.pos = s.target = at;
        s.vel = 0;
        setIndex(at);
        paint();
    }, [count, box, paint]);

    useEffect(
        () => () => {
            cancelAnimationFrame(live.current.raf);
            live.current.raf = 0;
        },
        [],
    );

    const handlers = {
        onPointerDown(e: React.PointerEvent<HTMLElement>) {
            if (latest.current.count === 0 || (e.pointerType === "mouse" && e.button !== 0)) return;
            const s = live.current;
            s.pressed = true;
            s.pointerId = e.pointerId;
            s.downX = e.clientX;
            s.downY = e.clientY;
        },
        onPointerMove(e: React.PointerEvent<HTMLElement>) {
            const s = live.current;
            if (s.pressed) {
                if (e.pointerId !== s.pointerId) return;
                const dx = e.clientX - s.downX;
                const dy = e.clientY - s.downY;
                if (Math.abs(dx) < DRAG_SLOP && Math.abs(dy) < DRAG_SLOP) return;
                s.pressed = false;
                // 세로로 움직이면 화면을 스크롤하려는 것이다 — 카드는 그대로 둔다
                if (Math.abs(dy) > Math.abs(dx)) return;
                cancelAnimationFrame(s.raf);
                s.raf = 0;
                s.dragging = true;
                s.startPos = s.pos;
                s.startIndex = clamp(Math.round(s.pos), 0, Math.max(0, latest.current.count - 1));
                // 여기서부터 손가락을 따라간다. 끌기로 정해지기까지 움직인 거리는 따르지 않아 카드가 튀지 않는다
                s.startPoint = s.lastPoint = e.clientX;
                s.lastTime = e.timeStamp;
                s.vel = 0;
                e.currentTarget.setPointerCapture(e.pointerId);
                return;
            }
            if (!s.dragging) return;
            const p = e.clientX;
            const page = pagePx(s.box);
            s.pos = dragPosition(s.startPos, p - s.startPoint, page, latest.current.count);
            const dt = (e.timeStamp - s.lastTime) / 1000;
            if (dt > 0 && page > 0) s.vel = blendVelocity(s.vel, -((p - s.lastPoint) / page) / dt);
            s.lastPoint = p;
            s.lastTime = e.timeStamp;
            paint();
        },
        onPointerUp(e: React.PointerEvent<HTMLElement>) {
            const s = live.current;
            s.pressed = false;
            if (!s.dragging) return;
            s.dragging = false;
            s.draggedAt = performance.now();
            // 멈춘 채로 한참 있다 뗐으면 쳐서 넘기려는 것이 아니다
            if (e.timeStamp - s.lastTime > 90) s.vel = 0;
            settle(settleTarget({ pos: s.pos, vel: s.vel }, s.startIndex, latest.current.count));
        },
        onKeyDown(e: React.KeyboardEvent<HTMLElement>) {
            if (e.key === "ArrowRight") goTo(live.current.target + 1);
            else if (e.key === "ArrowLeft") goTo(live.current.target - 1);
            else return;
            e.preventDefault();
        },
        /** 끌고 놓은 직후의 눌림은 카드를 여는 것이 아니다 */
        onClickCapture(e: React.MouseEvent<HTMLElement>) {
            if (performance.now() - live.current.draggedAt < CLICK_GUARD_MS) {
                e.preventDefault();
                e.stopPropagation();
            }
        },
        /** 마우스로 링크나 사진을 끌면 브라우저가 따로 끌기를 시작해 버린다 */
        onDragStart(e: React.DragEvent<HTMLElement>) {
            e.preventDefault();
        },
    };
    // 브라우저가 끌기를 가로채 취소해도 놓은 것과 똑같이 마무리한다
    const handlersWithCancel = { ...handlers, onPointerCancel: handlers.onPointerUp };

    return { stageRef, cardRefs, handlers: handlersWithCancel, index, goTo, box };
}
