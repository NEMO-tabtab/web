"use client";

import { useEffect, useState } from "react";

import { WAKE_TIMEOUT_MS } from "@/lib/api/wake";
import { cn } from "@/lib/cn";

import { Button } from "./Button";
import { Text } from "./Typography";

/** 이만큼 기다려도 끝나지 않을 때부터 보인다. 이미 깨어 있던 서버가 곧바로 답할 때 깜빡이지 않게 한다 */
const SHOW_AFTER_MS = 1_500;
const TICK_MS = 500;

/** 62 → "1분 2초", 8 → "8초" */
export function formatElapsed(seconds: number): string {
    if (seconds < 60) return `${seconds}초`;
    return `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;
}

export interface ServerWakeNoticeProps {
    /** 서버를 기다리기 시작한 때(ms). 기다리지 않을 때는 null — 아무것도 그리지 않는다 */
    since: number | null;
    /** 기다리기를 그만둔다 */
    onCancel: () => void;
    className?: string;
}

/**
 * 잠든 서버가 깨어나기를 기다리는 동안의 안내(#307) — 멈춘 것이 아니라는 말, 지나간 시간, 그만두는 방법.
 * 깨는 데 2분 가까이 걸리므로 시간이 흐르는 것이 보여야 하고, 기다리지 않고 나갈 길이 있어야 한다.
 */
export function ServerWakeNotice({ since, onCancel, className }: ServerWakeNoticeProps) {
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        if (since === null) return;
        setNow(Date.now());
        const timer = setInterval(() => setNow(Date.now()), TICK_MS);
        return () => clearInterval(timer);
    }, [since]);

    if (since === null) return null;
    const elapsed = Math.max(0, now - since);
    if (elapsed < SHOW_AFTER_MS) return null;

    const seconds = Math.floor(elapsed / 1000);
    const ratio = Math.min(1, elapsed / WAKE_TIMEOUT_MS);

    return (
        <div className={cn("space-y-2 rounded-nemo bg-cream px-3 py-3", className)}>
            {/* 알리는 말은 한 번만 읽히게 이 줄만 live 영역이다. 흐르는 시간은 읽지 않는다 */}
            <Text size="sm" weight="bold" role="status" className="break-keep">
                서버를 깨우는 중이에요. 2분 가까이 걸릴 수 있어요.
            </Text>
            <div aria-hidden className="h-2 w-full overflow-hidden rounded-full border border-line bg-paper">
                <div className="h-full bg-ink" style={{ width: `${Math.max(2, Math.round(ratio * 100))}%` }} />
            </div>
            <div className="flex items-center justify-between gap-2">
                <p className="font-sans text-xs tabular-nums text-ink-soft">{formatElapsed(seconds)} 지났어요</p>
                <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
                    기다리지 않기
                </Button>
            </div>
        </div>
    );
}
