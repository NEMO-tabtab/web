import React from "react";
import Link from "next/link";

import { cn } from "@/lib/cn";

import { oneLine } from "./oneLine";

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    /**
     * 선택 상태는 색이 아니라 먹 채움으로 표현한다 — 이 시스템의 핵심 원칙.
     * 값을 주면 켜고 끄는 칩이라 꺼져 있을 때(`false`) 중간 면(sand)이 깔린다.
     * 주지 않은 칩(값을 넣어 주는 추천, 태그, 링크)은 꺼짐이 없어서 종이색이다.
     */
    selected?: boolean;
    /** 값을 주면 오른쪽에 제거 버튼이 붙는다 */
    onRemove?: () => void;
    /** 상호작용이 없는 정적 태그로 쓸 때 */
    as?: "button" | "span";
    /** 주면 다른 화면으로 가는 링크가 된다. 링크 칩에는 선택 상태와 제거 버튼을 쓰지 않는다 */
    href?: string;
    children: React.ReactNode;
}

/**
 * 필터 알약 — 먹선 아웃라인, 평면. 그림자 없음.
 * 한 줄에 둔다. 사용자가 적은 긴 이름(시리즈·보관 장소)은 놓인 칸의 폭까지만 늘고 말줄임표로 줄인다(#532)
 */
const base =
    "inline-flex max-w-full items-center gap-1.5 whitespace-nowrap sticker rounded-full px-3.5 py-1.5 text-sm font-bold";

/** 누르는 칩은 높이 38px 이라 위아래로 조금 넓힌다 — 줄 사이 간격(8px) 안에서 끝난다(#533) */
const tap = "hit-44";

/** .field 와 같은 결의 포커스 링 — 3px 먹선 아웃라인 */
const focusRing = "focus-visible:outline-ink focus-visible:outline-3 focus-visible:outline-offset-2";

export function Chip({ selected, onRemove, as = "button", href, className, children, ...props }: ChipProps) {
    const stateClasses = selected ? "bg-ink text-paper" : selected === false ? "bg-sand text-ink" : "bg-paper text-ink";

    if (href) {
        return (
            <Link href={href} className={cn(base, tap, "sticker-press bg-paper text-ink", focusRing, className)}>
                {oneLine(children)}
            </Link>
        );
    }

    const content = (
        <>
            {oneLine(children)}
            {onRemove && (
                <span
                    role="button"
                    tabIndex={-1}
                    aria-label="제거"
                    onClick={(event) => {
                        event.stopPropagation();
                        onRemove();
                    }}
                    className="-mr-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-current opacity-60 hover:opacity-100"
                >
                    ×
                </span>
            )}
        </>
    );

    // 정적 태그는 누를 수 없으므로 눌림 피드백을 붙이지 않는다
    if (as === "span") {
        return <span className={cn(base, stateClasses, className)}>{content}</span>;
    }

    return (
        <button
            type="button"
            aria-pressed={selected ?? false}
            className={cn(
                base,
                tap,
                "sticker-press",
                stateClasses,
                focusRing,
                "disabled:pointer-events-none disabled:opacity-40",
                className,
            )}
            {...props}
        >
            {content}
        </button>
    );
}
