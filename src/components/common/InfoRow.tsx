import React from "react";

import { cn } from "@/lib/cn";

import { Digits } from "./Digits";

export interface InfoRowProps extends React.HTMLAttributes<HTMLDivElement> {
    label: React.ReactNode;
    value: React.ReactNode;
    /** 먹 채움(bg-ink) 위에서 쓸 때 */
    inverse?: boolean;
}

/** 라벨 ↔ 값 한 줄. 카드 안 목록에 쓴다. 값이 글자나 숫자면 숫자를 자릿수 칸에 맞춰 그려 세로로 쌓아도 줄이 맞는다(`Digits`, #389). */
export function InfoRow({ label, value, inverse = false, className, ...props }: InfoRowProps) {
    return (
        <div className={cn("flex items-center justify-between gap-4", className)} {...props}>
            <span className={cn("text-sm", inverse ? "text-paper/70" : "text-ink-soft")}>{label}</span>
            <span className={cn("text-sm font-bold", inverse ? "text-paper" : "text-ink")}>
                {typeof value === "string" || typeof value === "number" ? <Digits>{value}</Digits> : value}
            </span>
        </div>
    );
}
