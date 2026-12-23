"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

import type { HintStyle } from "./storage";

/*
 * 그 자리 안내 한 장(#562). 두 모양을 견준다.
 * - 말풍선: 가리키는 곳 바로 아래에 글 흐름대로 붙는다. 떠 있지 않아 하단 메뉴·저장 바를 가리지 않는다.
 * - 아래 카드: 모의 화면의 아래쪽(저장 바 위)에 뜨고, 가리키는 곳에는 점선 테두리가 생긴다.
 * 두 모양 모두 내용과 단추는 같다 — 자리만 다르다.
 */

export interface HintContent {
    title: string;
    text: string;
    /** 연습 중이면 "연습 2/5" */
    badge?: string;
    /** 큰 단추. 없으면 단추 없이 할 일을 기다린다(연습에서 직접 눌러야 하는 단계) */
    primary?: { label: string; onClick: () => void };
    /** 글자 단추(안내 그만 보기, 연습 그만하기) */
    secondary?: { label: string; onClick: () => void };
}

/** 가리키는 곳에 거는 테두리 — 색이 아니라 선으로 표시한다 */
export const anchorRing = "rounded-nemo outline-dashed outline-2 outline-offset-4 outline-ink";

function HintBody({ content }: { content: HintContent }) {
    return (
        <div className="space-y-2">
            <p className="flex flex-wrap items-center gap-2">
                {content.badge && (
                    <span className="rounded-full bg-paper px-2 py-0.5 text-xs font-bold text-ink">
                        {content.badge}
                    </span>
                )}
                <span className="text-base font-bold">{content.title}</span>
            </p>
            <p className="text-sm leading-relaxed">{content.text}</p>
            {(content.primary || content.secondary) && (
                <div className="flex flex-wrap items-center justify-end gap-x-2">
                    {content.secondary && (
                        <button
                            type="button"
                            onClick={content.secondary.onClick}
                            className="min-h-11 px-2 text-sm text-paper/80 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-paper"
                        >
                            {content.secondary.label}
                        </button>
                    )}
                    {content.primary && (
                        <button
                            type="button"
                            onClick={content.primary.onClick}
                            className="sticker-press min-h-11 rounded-full bg-paper px-5 text-sm font-bold text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-paper"
                        >
                            {content.primary.label}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

/** 꼬리를 말풍선의 모서리에서 이만큼(px) 안쪽까지만 둔다 */
const TAIL_EDGE = 24;

/** 말풍선 — 가리키는 곳 바로 아래에 둔다. 꼬리가 위의 그곳(이름표가 붙은 요소)의 가운데를 가리킨다 */
export function HintBubble({
    anchor,
    content,
    className,
}: {
    anchor: string;
    content: HintContent;
    className?: string;
}) {
    const wrapRef = useRef<HTMLDivElement>(null);
    const [tail, setTail] = useState(TAIL_EDGE);

    useLayoutEffect(() => {
        const wrap = wrapRef.current;
        if (!wrap) return;
        const measure = () => {
            const root = wrap.closest("[data-lab]") ?? document;
            const target = root.querySelector(`[data-tutorial="${anchor}"]`);
            if (!target) return;
            const box = wrap.getBoundingClientRect();
            const aim = target.getBoundingClientRect();
            const center = aim.left + aim.width / 2 - box.left;
            setTail(Math.min(box.width - TAIL_EDGE, Math.max(TAIL_EDGE, center)));
        };
        measure();
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(measure);
        observer.observe(wrap);
        return () => observer.disconnect();
    }, [anchor]);

    return (
        <div ref={wrapRef} role="status" className={cn("toast-pop relative mt-4", className)}>
            <span
                aria-hidden="true"
                style={{ left: tail - 8 }}
                className="absolute -top-2 size-4 rotate-45 rounded-sm bg-ink"
            />
            <div className="relative rounded-nemo bg-ink px-4 py-3 text-paper">
                <HintBody content={content} />
            </div>
        </div>
    );
}

/** 아래 카드 — 모의 화면의 아래쪽에 뜬다. 부르는 쪽이 자리(absolute)를 정한다 */
export function HintCard({ content, className }: { content: HintContent; className?: string }) {
    return (
        <div role="status" className={cn("toast-pop rounded-nemo bg-ink px-4 py-3 text-paper", className)}>
            <HintBody content={content} />
        </div>
    );
}

export interface HintSlotProps {
    /** 이 자리의 이름표 */
    anchor: string;
    /** 지금 보여 줄 안내가 가리키는 곳 */
    activeAnchor: string | null;
    style: HintStyle;
    content: HintContent | null;
    className?: string;
}

/** 이름표가 붙은 자리 바로 뒤에 둔다. 말풍선 모양이고 이 자리를 가리킬 때만 그린다 */
export function HintSlot({ anchor, activeAnchor, style, content, className }: HintSlotProps) {
    if (style !== "bubble" || !content || activeAnchor !== anchor) return null;
    return <HintBubble anchor={anchor} content={content} className={className} />;
}
