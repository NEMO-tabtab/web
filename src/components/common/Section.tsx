import React from "react";

import { cn } from "@/lib/cn";

import { descriptionGap, sectionHasUnderline } from "./headingUnderline";

export interface SectionProps extends Omit<React.HTMLAttributes<HTMLElement>, "title"> {
    title?: React.ReactNode;
    description?: React.ReactNode;
    /** 제목 오른쪽에 놓이는 슬롯 (전체보기 링크 등) */
    action?: React.ReactNode;
    /** 제목 태그. 페이지 h1 아래에 놓이므로 기본은 h2. */
    titleAs?: "h2" | "h3" | "h4";
    /**
     * 제목 밑의 낙서 밑줄(디자인 규칙 U9). 구역 제목(h2)은 기본으로 깔고, 작은 제목(h3·h4)은 깔지 않는다.
     * 밑줄이 어울리지 않는 곳에서만 `underline={false}` 로 뺀다.
     */
    underline?: boolean;
    /** 제목에 덧붙일 클래스. */
    titleClassName?: string;
    children: React.ReactNode;
}

/** 제목 + 본문 블록. 페이지가 반복적으로 손으로 만들던 `<section className="space-y-4">` 를 대체한다. */
export function Section({
    title,
    description,
    action,
    titleAs: TitleTag = "h2",
    underline,
    titleClassName,
    children,
    className,
    ...props
}: SectionProps) {
    const underlined = sectionHasUnderline(TitleTag, underline);

    return (
        <section className={cn("space-y-4", className)} {...props}>
            {(title || action) && (
                <div className="flex items-end justify-between gap-4">
                    <div className="min-w-0">
                        {/* 제목은 `font-display`(굵게·자간), 낙서 밑줄은 제목에만(U9) */}
                        {title && (
                            <TitleTag className={cn("font-display text-lg", underlined && "scribble", titleClassName)}>
                                {title}
                            </TitleTag>
                        )}
                        {/* 밑줄은 제목 아래로 7px 내려오므로, 밑줄이 있으면 설명을 그만큼 더 띄운다 */}
                        {description && (
                            <p className={cn("text-ink-soft text-sm", descriptionGap(underlined && Boolean(title)))}>
                                {description}
                            </p>
                        )}
                    </div>
                    {action && <div className="shrink-0">{action}</div>}
                </div>
            )}
            {children}
        </section>
    );
}
