"use client";

import { useEffect, useRef, useState } from "react";

import type { PileEngine, PileStats } from "./engine";

export interface PileViewerProps {
    count: number;
    designs: number;
    runId: number;
    autoRotate: boolean;
    onStats: (stats: PileStats) => void;
}

/** 3D 장면을 담는 틀. 그리는 코드(three)는 열릴 때 따로 내려받는다 — 앱의 다른 화면에는 들어가지 않는다 */
export default function PileViewer({ count, designs, runId, autoRotate, onStats }: PileViewerProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const engineRef = useRef<PileEngine | null>(null);
    const onStatsRef = useRef(onStats);
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState<string | null>(null);

    useEffect(() => {
        onStatsRef.current = onStats;
    });

    useEffect(() => {
        let cancelled = false;
        let engine: PileEngine | null = null;
        (async () => {
            try {
                const { PileEngine } = await import("./engine");
                if (cancelled || !containerRef.current) return;
                engine = new PileEngine(containerRef.current, (stats) => onStatsRef.current(stats));
                engineRef.current = engine;
                setReady(true);
            } catch (error) {
                if (!cancelled) setFailed(error instanceof Error ? error.message : "3D 그림을 시작하지 못했어요");
            }
        })();
        return () => {
            cancelled = true;
            engine?.dispose();
            engineRef.current = null;
        };
    }, []);

    useEffect(() => {
        if (ready) void engineRef.current?.setPile({ count, designs, runId });
    }, [ready, count, designs, runId]);

    useEffect(() => {
        if (ready) engineRef.current?.setAutoRotate(autoRotate);
    }, [ready, autoRotate]);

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
