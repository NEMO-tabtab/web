"use client";

import { useEffect, useRef, useState } from "react";

import type { PileEngine, PileStats, Quality } from "./engine";

export interface PileViewerProps {
    count: number;
    designs: number;
    runId: number;
    autoRotate: boolean;
    /** 바뀌면 장면을 처음부터 다시 만든다(그리는 방식이 달라서) */
    quality: Quality;
    onStats: (stats: PileStats) => void;
}

/** 3D 장면을 담는 틀. 그리는 코드(three)는 열릴 때 따로 내려받는다 — 앱의 다른 화면에는 들어가지 않는다 */
export default function PileViewer({ count, designs, runId, autoRotate, quality, onStats }: PileViewerProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const onStatsRef = useRef(onStats);
    const [engine, setEngine] = useState<PileEngine | null>(null);
    const [failed, setFailed] = useState<string | null>(null);

    useEffect(() => {
        onStatsRef.current = onStats;
    });

    // 화질이 바뀌면 그리는 방식이 달라지므로 장면을 새로 만든다
    useEffect(() => {
        let cancelled = false;
        let created: PileEngine | null = null;
        setFailed(null);
        (async () => {
            try {
                const { PileEngine } = await import("./engine");
                if (cancelled || !containerRef.current) return;
                created = new PileEngine(containerRef.current, quality, (stats) => onStatsRef.current(stats));
                setEngine(created);
            } catch (error) {
                if (!cancelled) setFailed(error instanceof Error ? error.message : "3D 그림을 시작하지 못했어요");
            }
        })();
        return () => {
            cancelled = true;
            created?.dispose();
            setEngine(null);
        };
    }, [quality]);

    useEffect(() => {
        if (engine) void engine.setPile({ count, designs, runId });
    }, [engine, count, designs, runId]);

    useEffect(() => {
        engine?.setAutoRotate(autoRotate);
    }, [engine, autoRotate]);

    return (
        <>
            <div
                ref={containerRef}
                className="absolute inset-0"
                role="img"
                aria-label="아크릴 키링이 쌓인 더미. 끌어서 돌려 볼 수 있어요"
            />
            {failed && (
                <p className="absolute inset-0 flex items-center justify-center break-keep p-6 text-center text-sm text-ink-soft">
                    이 기기에서는 3D 그림을 열 수 없어요. ({failed})
                </p>
            )}
        </>
    );
}
