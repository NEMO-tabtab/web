"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import { revealDelta, scrollEdges, wheelScrollAmount } from "@/lib/scrollRow";
import { Button } from "./Button";
import { Icon } from "./Icon";

/** 고른 칸으로 보는 것 — 칩의 `aria-pressed`, 현재 위치의 `aria-current` */
const REVEAL_SELECTOR = '[aria-pressed="true"], [aria-current="true"]';

/** 고른 칸이 줄 끝에서 떨어져 있을 거리(px). 흐린 끝(1.75rem)과 화살표 단추(2rem + 여백)에 가리지 않는 값 */
const REVEAL_MARGIN = 48;

const prefersCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface ScrollRowProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children" | "role"> {
    /** 줄의 이름 — 화면 낭독기가 읽고, 화살표 단추 이름의 앞부분이 된다 */
    label: string;
    /**
     * 고른 칸이 바뀔 때마다 바뀌는 값. 바뀌면 고른 칸(`aria-pressed`)이 줄 안에 온전히 보이도록 옮긴다.
     * 처음 그릴 때도 한 번 맞춘다(고른 채로 들어온 경우).
     */
    revealKey?: string | number;
    /** 안쪽 줄을 목록(`ul`)으로 그린다. 자식은 `li` 여야 한다 */
    list?: boolean;
    /** 안쪽 줄에 덧붙일 클래스(간격 등) */
    trackClassName?: string;
    children: React.ReactNode;
}

/**
 * 옆으로 넘기는 한 줄 — 필터 칩·카드 줄(#385).
 *
 * - 넘기는 줄(스크롤바)은 숨기고, 더 이어지는 쪽의 끝을 흐리게 해서 "옆에 더 있다"를 보여 준다.
 * - 마우스가 있는 기기(컴퓨터)에서는 넘칠 때만 양 끝에 화살표 단추가 나오고, 마우스 휠로도 옆으로 움직인다.
 *   화살표는 마우스 편의라 Tab 순서에는 넣지 않는다 — 키보드는 칸을 하나씩 거치고, 포커스를 받은 칸은 브라우저가 보이게 옮긴다.
 * - 고른 칸이 화면 밖이면 보이는 자리로 가져온다(`revealKey`).
 * - 좌우 `-mx-4`/`px-4` 는 `PageShell` 의 좌우 여백과 같은 값이다. 줄이 화면 가장자리까지 이어져 보인다.
 */
export function ScrollRow({
    label,
    revealKey,
    list = false,
    trackClassName,
    className,
    children,
    ...props
}: ScrollRowProps) {
    const scrollerRef = useRef<HTMLDivElement>(null);
    const [edges, setEdges] = useState({ start: false, end: false });

    const measure = useCallback(() => {
        const scroller = scrollerRef.current;
        if (!scroller) return;
        const next = scrollEdges(scroller);
        setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
    }, []);

    // 넘치는지 — 처음, 칸이 늘거나 줄 때, 화면 크기가 바뀔 때, 넘길 때마다 다시 잰다
    useEffect(() => {
        const scroller = scrollerRef.current;
        if (!scroller) return;
        measure();
        scroller.addEventListener("scroll", measure, { passive: true });
        const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
        observer?.observe(scroller);
        if (scroller.firstElementChild) observer?.observe(scroller.firstElementChild);
        return () => {
            scroller.removeEventListener("scroll", measure);
            observer?.disconnect();
        };
    }, [measure]);

    // 마우스 휠 — 위아래로 굴리면 줄이 옆으로 움직인다. 끝에 닿았거나 넘치지 않으면 화면이 그대로 넘어간다.
    // React 의 onWheel 은 수동(passive) 이벤트라 preventDefault 를 못 쓰므로 직접 단다
    useEffect(() => {
        const scroller = scrollerRef.current;
        if (!scroller) return;
        const onWheel = (event: WheelEvent) => {
            const amount = wheelScrollAmount({
                deltaX: event.deltaX,
                deltaY: event.deltaY,
                deltaMode: event.deltaMode,
                ctrlKey: event.ctrlKey,
                scrollLeft: scroller.scrollLeft,
                clientWidth: scroller.clientWidth,
                scrollWidth: scroller.scrollWidth,
            });
            if (amount === null) return;
            event.preventDefault();
            scroller.scrollLeft += amount;
        };
        scroller.addEventListener("wheel", onWheel, { passive: false });
        return () => scroller.removeEventListener("wheel", onWheel);
    }, []);

    // 고른 칸이 화면 밖이면 보이게 — 처음에는 바로, 그 뒤로는 부드럽게(움직임 줄이기 설정이면 늘 바로)
    const revealed = useRef(false);
    useEffect(() => {
        const scroller = scrollerRef.current;
        const target = scroller?.querySelector<HTMLElement>(REVEAL_SELECTOR);
        const first = !revealed.current;
        revealed.current = true;
        if (!scroller || !target) return;

        const view = scroller.getBoundingClientRect();
        const item = target.getBoundingClientRect();
        const delta = revealDelta({
            viewLeft: view.left,
            viewRight: view.right,
            itemLeft: item.left,
            itemRight: item.right,
            margin: REVEAL_MARGIN,
        });
        if (delta !== 0) scroller.scrollBy({ left: delta, behavior: first || prefersCalm() ? "auto" : "smooth" });
    }, [revealKey]);

    const nudge = (direction: -1 | 1) => {
        const scroller = scrollerRef.current;
        if (!scroller) return;
        const step = Math.max(scroller.clientWidth * 0.8, 120);
        scroller.scrollBy({ left: direction * step, behavior: prefersCalm() ? "auto" : "smooth" });
    };

    const Track = list ? "ul" : "div";

    return (
        <div role="group" aria-label={label} className={cn("relative -mx-4", className)} {...props}>
            <div ref={scrollerRef} className="scroll-row px-4" data-more-start={edges.start} data-more-end={edges.end}>
                <Track
                    // list-style 을 지우면 Safari 의 화면 낭독기가 목록으로 읽지 않는다 — 역할을 직접 준다
                    role={list ? "list" : undefined}
                    className={cn("flex w-max items-center gap-2 py-1.5", trackClassName)}
                >
                    {children}
                </Track>
            </div>

            {edges.start && <Arrow side="start" label={`${label} 왼쪽으로 넘기기`} onClick={() => nudge(-1)} />}
            {edges.end && <Arrow side="end" label={`${label} 오른쪽으로 넘기기`} onClick={() => nudge(1)} />}
        </div>
    );
}

interface ArrowProps {
    side: "start" | "end";
    label: string;
    onClick: () => void;
}

/** 줄 끝의 화살표 단추 — 마우스가 있는 기기에서만 보인다(`.scroll-row-arrow`, globals.css) */
function Arrow({ side, label, onClick }: ArrowProps) {
    return (
        <span
            className={cn(
                "scroll-row-arrow absolute top-1/2 -translate-y-1/2",
                side === "start" ? "left-1" : "right-1",
            )}
        >
            <Button
                variant="secondary"
                shape="circle"
                size="sm"
                tabIndex={-1}
                aria-label={label}
                onClick={onClick}
                leftIcon={<Icon name={side === "start" ? "chevron-left" : "chevron-right"} className="text-lg" />}
            />
        </span>
    );
}
