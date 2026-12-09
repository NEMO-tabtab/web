"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

import { Button, Text } from "@/components/common";

import { SLOW_FACTOR, pressedBeforeEnd, quickMsFor, scaled, slotForTap, type MotionId } from "./motions";

/** 빠른 등록이 한 번에 보여 주는 칸 흉내 — 6칸이 차면 비우고 다시 채운다 */
const SLOTS = 6;

interface QuickLabProps {
    motion: MotionId;
    reduced: boolean;
    slow: boolean;
}

/**
 * 연속으로 저장하는 흐름(빠른 등록) 시험 — 저장 버튼을 계속 눌러도 움직임이 앞을 막지 않는지 본다.
 * 칸마다 움직임을 따로 돌리고, 버튼은 움직임 중에도 늘 눌린다. 아무것도 저장하지 않는다.
 */
export default function QuickLab({ motion, reduced, slow }: QuickLabProps) {
    /** 칸마다 몇 번째로 눌러 채웠는지. 0이면 빈 칸이고, 번호가 바뀌면 움직임이 다시 시작한다 */
    const [tiles, setTiles] = useState<number[]>(() => Array<number>(SLOTS).fill(0));
    const [stats, setStats] = useState({ taps: 0, early: 0 });
    const taps = useRef(0);
    const lastTapAt = useRef<number | null>(null);
    const timers = useRef<number[]>([]);

    const quickMs = scaled(quickMsFor(motion, reduced), slow);

    useEffect(() => {
        const pending = timers.current;
        return () => {
            pending.splice(0).forEach((id) => window.clearTimeout(id));
        };
    }, []);

    const tap = () => {
        const now = performance.now();
        const early = pressedBeforeEnd(lastTapAt.current, now, quickMs);
        lastTapAt.current = now;
        const { slot, clearFirst } = slotForTap(taps.current, SLOTS);
        taps.current += 1;
        const id = taps.current;
        setTiles((previous) => {
            const next = clearFirst ? Array<number>(SLOTS).fill(0) : [...previous];
            next[slot] = id;
            return next;
        });
        setStats((previous) => ({ taps: previous.taps + 1, early: previous.early + (early ? 1 : 0) }));
    };

    const burst = (count: number, gapMs: number) => {
        for (let i = 0; i < count; i += 1) {
            timers.current.push(window.setTimeout(tap, scaled(i * gapMs, slow)));
        }
    };

    const clear = () => {
        timers.current.splice(0).forEach((id) => window.clearTimeout(id));
        taps.current = 0;
        lastTapAt.current = null;
        setTiles(Array<number>(SLOTS).fill(0));
        setStats({ taps: 0, early: 0 });
    };

    return (
        <div
            className="lab387-quick space-y-3"
            data-motion={motion}
            data-reduced={reduced ? "yes" : "no"}
            style={{ "--lab-slow": slow ? SLOW_FACTOR : 1 } as CSSProperties}
        >
            <ul className="grid grid-cols-6 gap-2" aria-label="담은 사진 칸">
                {tiles.map((id, slot) => (
                    <li
                        key={slot}
                        className="relative flex aspect-square items-center justify-center rounded-xl border border-line bg-cream"
                    >
                        {id !== 0 && (
                            <span key={id} className="absolute inset-0 flex items-center justify-center">
                                <span className="lab387-qtile flex size-[70%] items-center justify-center rounded-lg border-2 border-ink bg-paper text-ink">
                                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                                        <circle cx="8" cy="8" r="5" stroke="currentColor" strokeWidth="1.6" />
                                        <path
                                            d="M3 8h10"
                                            stroke="currentColor"
                                            strokeWidth="1.6"
                                            strokeLinecap="round"
                                        />
                                    </svg>
                                </span>
                                {motion === "stamp" && (
                                    <span
                                        className="lab387-qmark absolute inset-[6%] rounded-full border-[3px] border-ink/70"
                                        aria-hidden="true"
                                    />
                                )}
                                {motion === "check" && (
                                    <svg
                                        className="absolute inset-0 m-auto"
                                        width="26"
                                        height="26"
                                        viewBox="-13 -13 26 26"
                                        fill="none"
                                        aria-hidden="true"
                                    >
                                        <path
                                            className="lab387-qtick"
                                            d="M-6 0.5 L-1.5 5 L7 -5"
                                            stroke="var(--color-ink)"
                                            strokeWidth="3.4"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        />
                                    </svg>
                                )}
                            </span>
                        )}
                    </li>
                ))}
            </ul>

            <Button fullWidth size="lg" onClick={tap}>
                저장하고 다음 물건
            </Button>
            <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => burst(5, 300)}>
                    0.3초 간격으로 5번
                </Button>
                <Button variant="outline" size="sm" onClick={() => burst(8, 120)}>
                    0.12초 간격으로 8번
                </Button>
                <Button variant="ghost" size="sm" onClick={clear}>
                    비우기
                </Button>
            </div>
            <Text size="sm" tone="muted" role="status" aria-live="polite">
                {stats.taps === 0
                    ? "버튼을 빠르게 여러 번 눌러 보세요. 움직임이 끝나기를 기다리지 않고 계속 눌려야 해요."
                    : `${stats.taps}번 저장했어요. 앞의 움직임이 끝나기 전에 또 누른 것은 ${stats.early}번이에요.`}
            </Text>
        </div>
    );
}
