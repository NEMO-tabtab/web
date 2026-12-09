import React from "react";

import { cn } from "@/lib/cn";
import { formatWon } from "@/lib/format";

export const priceSizes = {
    sm: { amount: "text-sm", unit: "text-xs" },
    md: { amount: "text-lg", unit: "text-xs" },
    lg: { amount: "text-2xl", unit: "text-sm" },
    xl: { amount: "text-3xl sm:text-4xl", unit: "text-base" },
} as const;

/**
 * 금액 글자가 길어질 때 글자 크기를 한두 단계 줄인다(#397). 쉼표까지 센 글자 수가 `keep` 를 넘으면 `step1`, `step2Over` 를 넘으면 `step2`.
 * 가격은 9자리까지지만 합계(가격 × 수량을 모두 더한 값)는 그보다 길어질 수 있어서, 상자 밖으로 넘치지 않게 줄인다.
 */
const priceFit: Record<keyof typeof priceSizes, { keep: number; step1: string; step2Over: number; step2: string }> = {
    sm: { keep: 12, step1: "text-xs", step2Over: 99, step2: "text-xs" },
    md: { keep: 11, step1: "text-base", step2Over: 15, step2: "text-sm" },
    lg: { keep: 11, step1: "text-xl", step2Over: 14, step2: "text-lg" },
    xl: { keep: 12, step1: "text-2xl", step2Over: 15, step2: "text-xl" },
};

/** 금액 글자(쉼표 포함)의 길이에 맞는 글자 크기. 짧으면 크기 그대로 */
export function priceAmountClass(size: keyof typeof priceSizes, text: string): string {
    const fit = priceFit[size];
    if (text.length > fit.step2Over) return fit.step2;
    if (text.length > fit.keep) return fit.step1;
    return priceSizes[size].amount;
}

export interface PriceProps extends React.HTMLAttributes<HTMLSpanElement> {
    value: number | string | null | undefined;
    size?: keyof typeof priceSizes;
    /** 먹 채움(bg-ink) 위에서 쓸 때 */
    inverse?: boolean;
    unit?: string;
}

/**
 * 금액 표시. 숫자는 언제나 `font-sans tabular-nums` 로 빠져나온다 —
 * 손글씨 페이스(Gaegu)는 숫자 글리프가 불규칙해 금액에 쓸 수 없다.
 *
 * 아주 큰 금액도 상자 밖으로 넘치지 않는다(#397): 글자가 길면 글자 크기를 줄이고, 그래도 모자라면 단위가 다음 줄로 내려가고
 * 숫자도 줄바꿈된다. 숫자를 줄임표(…)로 자르지 않는다 — 금액이 잘리면 틀린 금액처럼 읽힌다.
 */
export function Price({ value, size = "md", inverse = false, unit = "원", className, ...props }: PriceProps) {
    const scale = priceSizes[size];
    const text = formatWon(value);

    return (
        <span className={cn("inline-flex max-w-full flex-wrap items-baseline gap-x-1", className)} {...props}>
            <span
                className={cn(
                    "min-w-0 break-all font-sans font-bold tabular-nums",
                    priceAmountClass(size, text),
                    inverse ? "text-paper" : "text-ink",
                )}
            >
                {text}
            </span>
            <span
                className={cn(
                    "shrink-0 font-sans font-medium",
                    scale.unit,
                    inverse ? "text-paper/70" : "text-ink-soft",
                )}
            >
                {unit}
            </span>
        </span>
    );
}
