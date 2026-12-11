"use client";

import { useEffect, useRef, useState } from "react";

import { Nemo } from "@/components/nemo/Nemo";
import { NOD_SOUND, nodFrameAt, saveMotionMs, FRAME_MS, NOD_FRAMES } from "@/lib/saveMotion/nod";

/**
 * 저장하는 순간의 "네모 끄덕"(#387). 화면을 덮고 네모가 올라와 꾸벅한 뒤 `onDone` 을 부른다.
 * 덮개는 스스로 사라지지 않는다 — 다음 화면으로 넘어가면서 함께 없어진다. 그사이 저장한 화면이 다시 보이지 않게.
 * 움직임을 줄이도록 설정한 기기에서는 움직임 없이 "저장했어요" 표시만 잠깐 보인다.
 */
export function SaveNod({ onDone }: { onDone: () => void }) {
    const [reduced] = useState(
        () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
    const [frame, setFrame] = useState(NOD_FRAMES[0]);
    const done = useRef(onDone);

    useEffect(() => {
        done.current = onDone;
    });

    useEffect(() => {
        const startedAt = performance.now();
        const ticker = reduced
            ? null
            : window.setInterval(() => setFrame(nodFrameAt(performance.now() - startedAt)), FRAME_MS / 2);
        const timer = window.setTimeout(() => done.current(), saveMotionMs(reduced));
        return () => {
            if (ticker !== null) window.clearInterval(ticker);
            window.clearTimeout(timer);
        };
    }, [reduced]);

    return (
        <div className="save-nod fixed inset-0 z-[70] flex items-center justify-center bg-paper/90">
            <p role="status" className="sr-only">
                저장했어요
            </p>
            {reduced ? (
                <p className="sticker rounded-nemo bg-paper px-6 py-4 font-display text-lg" aria-hidden="true">
                    저장했어요
                </p>
            ) : (
                <div className="relative" aria-hidden="true">
                    <div style={{ transform: `translateY(${frame.dy}px) rotate(${frame.rotate}deg)` }}>
                        <Nemo pose={frame.pose} expression={frame.expression} size={128} />
                    </div>
                    <span className="save-nod-sound absolute -right-16 -top-1 font-display text-lg">{NOD_SOUND}</span>
                </div>
            )}
        </div>
    );
}
