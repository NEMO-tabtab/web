"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";

import { Button, Chip, Text } from "@/components/common";

import {
    DROPPED_MS,
    LINES_PER_ROW,
    ROW_COUNTS,
    SCROLL_MS,
    scrollPosition,
    summarizeFrames,
    type FrameSummary,
    type RowCount,
} from "./bench";
import { MODES, type RoundMode } from "./modes";

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

interface Measured {
    /** 후보를 바꿔 다시 그리고 두 프레임이 지날 때까지(ms) */
    drawMs: number;
    summary: FrameSummary | null;
}

function BenchRows({ count }: { count: number }) {
    return (
        <>
            {Array.from({ length: count }, (_, index) => (
                <div key={index} className="sticker flex items-center gap-3 rounded-nemo bg-paper p-2.5">
                    <span className="sticker h-12 w-12 shrink-0 rounded-nemo bg-cream" />
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-bold">우사기 아크릴 키링 {index + 1}</p>
                        <p className="text-[11px] text-ink-soft">뽑은 곳 · 홍대 가챠샵</p>
                    </div>
                    <span className="sticker rounded-full bg-paper px-2 py-0.5 text-[11px] font-bold">가챠</span>
                </div>
            ))}
        </>
    );
}

/** 목록을 위아래로 쓸면서 화면이 얼마나 부드럽게 갱신되는지 잰다. 누른 기기에서 그대로 재므로 휴대폰에서 눌러 볼 것 */
export function PerfBench() {
    const [rows, setRows] = useState<RowCount>(60);
    const [mode, setMode] = useState<RoundMode>("now");
    const [running, setRunning] = useState<RoundMode | null>(null);
    const [results, setResults] = useState<Partial<Record<RoundMode, Measured>>>({});
    const hostRef = useRef<HTMLDivElement>(null);

    const run = async () => {
        setResults({});
        const done: Partial<Record<RoundMode, Measured>> = {};
        for (const item of MODES) {
            setRunning(item.id);
            const started = performance.now();
            flushSync(() => setMode(item.id));
            await nextFrame();
            await nextFrame();
            const drawMs = performance.now() - started;

            const host = hostRef.current;
            let summary: FrameSummary | null = null;
            if (host) {
                const reach = host.scrollHeight - host.clientHeight;
                const intervals: number[] = [];
                await new Promise<void>((resolve) => {
                    const begin = performance.now();
                    let last = begin;
                    const tick = (now: number) => {
                        intervals.push(now - last);
                        last = now;
                        const elapsed = now - begin;
                        host.scrollTop = scrollPosition(elapsed, SCROLL_MS) * reach;
                        if (elapsed < SCROLL_MS) requestAnimationFrame(tick);
                        else resolve();
                    };
                    requestAnimationFrame(tick);
                });
                host.scrollTop = 0;
                // 첫 간격에는 시작을 기다린 시간이 섞여 있다
                summary = summarizeFrames(intervals.slice(1));
            }
            done[item.id] = { drawMs: Math.round(drawMs), summary };
            setResults({ ...done });
        }
        setRunning(null);
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="줄 수">
                {ROW_COUNTS.map((count) => (
                    <Chip key={count} selected={count === rows} onClick={() => !running && setRows(count)}>
                        {count}줄
                    </Chip>
                ))}
            </div>
            <Text size="xs" tone="muted">
                한 줄에 선이 {LINES_PER_ROW}개라 {rows}줄이면 선이 {rows * LINES_PER_ROW}개 그려져요. 누르면 네 후보를
                차례로 {Math.round(SCROLL_MS / 100) / 10}초씩 위아래로 쓸어 보며 재요. 한 번 재면 오차가 크니 두세 번
                눌러 보세요.
            </Text>
            <Button variant="secondary" size="sm" onClick={() => void run()} isLoading={running !== null}>
                {running ? `재는 중… ${MODES.find((item) => item.id === running)?.label}` : "성능 재 보기"}
            </Button>

            <div data-round={mode} className="overflow-hidden rounded-nemo border border-line">
                <div ref={hostRef} className="h-[240px] space-y-2.5 overflow-y-auto bg-paper p-3">
                    <BenchRows count={rows} />
                </div>
            </div>

            <div className="divide-y divide-line overflow-hidden rounded-nemo border border-line">
                <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr_1fr] gap-1 px-3 py-2 text-[11px] font-bold text-ink-soft">
                    <span>후보</span>
                    <span>그리기</span>
                    <span>초당</span>
                    <span>느린 5%</span>
                    <span>끊김</span>
                </div>
                {MODES.map((item) => {
                    const measured = results[item.id];
                    return (
                        <div
                            key={item.id}
                            className="grid grid-cols-[1.4fr_1fr_1fr_1fr_1fr] items-center gap-1 px-3 py-2 text-xs"
                        >
                            <span className="font-bold">{item.label}</span>
                            {measured ? (
                                <>
                                    <span className="font-sans tabular-nums">{measured.drawMs}ms</span>
                                    <span className="font-sans tabular-nums">{measured.summary?.fps ?? "—"}번</span>
                                    <span className="font-sans tabular-nums">{measured.summary?.p95Ms ?? "—"}ms</span>
                                    <span className="font-sans tabular-nums">{measured.summary?.dropped ?? "—"}번</span>
                                </>
                            ) : (
                                <span className="col-span-4 text-ink-soft">
                                    {running === item.id ? "재는 중…" : "—"}
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>
            <Text size="xs" tone="muted">
                ‘그리기’는 후보를 바꿔 {rows}줄을 다시 그리는 데 걸린 시간, ‘초당’은 스크롤하는 동안 화면이 갱신된
                횟수(60에 가까울수록 부드러워요), ‘느린 5%’는 느린 쪽 순간의 간격, ‘끊김’은 {DROPPED_MS}ms보다 오래 걸린
                횟수예요.
            </Text>
        </div>
    );
}
