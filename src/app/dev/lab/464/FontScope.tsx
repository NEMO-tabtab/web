import React from "react";

import { cn } from "@/lib/cn";

import type { FontId } from "./candidates";
import { FAMILIES } from "./fonts";

const FAMILY: Record<FontId, string | null> = {
    now: null,
    mix: FAMILIES.round,
    round: FAMILIES.round,
    gowun: FAMILIES.gowun,
    pretendard: FAMILIES.pretendard,
};

/**
 * 안쪽 글자를 고른 글꼴로 그린다. 앱의 글꼴 클래스(font-sans·font-display)가 읽는 `--font-hand` 를
 * 이 칸 안에서만 바꾸므로, 앱 부품을 그대로 두고 글꼴만 갈아 볼 수 있다.
 */
export function FontScope({
    font,
    className,
    children,
}: {
    font: FontId;
    className?: string;
    children: React.ReactNode;
}) {
    const family = FAMILY[font];
    return (
        <div
            data-lab-font={font}
            className={cn("font-sans", className)}
            style={family ? ({ "--font-hand": family } as React.CSSProperties) : undefined}
        >
            {children}
        </div>
    );
}
