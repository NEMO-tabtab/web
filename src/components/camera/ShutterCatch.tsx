"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { Nemo } from "@/components/nemo/Nemo";
import { CATCH_FRAME_MS, catchFrames } from "@/lib/camera/shutterCatch";

export interface ShutterCatchProps {
    /** 방금 찍은 사진의 주소. 사진을 만드는 동안(수십 ms)은 없다 — 그 사이 카드는 빈 종이로 보인다 */
    photoUrl: string | null;
    /** 사진의 가로 ÷ 세로. 카드가 같은 모양이 된다 */
    aspect: number;
    /** 움직임이 끝났을 때 */
    onDone: () => void;
}

const prefersCalm = (): boolean =>
    typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

/**
 * 찍은 순간의 움직임(#333) — 카메라 화면 위에 겹쳐, 찍힌 사진을 네모가 두 손으로 받아 드는 모습을 끊어 보여 준다.
 * 가장 가까운 `relative` 부모(카메라 화면)를 가득 덮고, 누르는 것을 막지 않는다.
 * 셔터를 또 눌러 `key` 가 바뀌면 처음부터 다시 돈다.
 */
export function ShutterCatch({ photoUrl, aspect, onDone }: ShutterCatchProps) {
    // 처음 그릴 때의 설정으로 고정한다 — 도는 중에 설정이 바뀌어도 장면 목록이 바뀌지 않게
    const [frames] = useState(() => catchFrames(prefersCalm()));
    const [index, setIndex] = useState(0);
    const doneRef = useRef(onDone);
    doneRef.current = onDone;

    useEffect(() => {
        let at = 0;
        let timer: number | undefined;
        const wait = () => {
            timer = window.setTimeout(() => {
                at += 1;
                if (at >= frames.length) {
                    doneRef.current();
                    return;
                }
                setIndex(at);
                wait();
            }, frames[at].ms ?? CATCH_FRAME_MS);
        };
        wait();
        return () => window.clearTimeout(timer);
    }, [frames]);

    const frame = frames[index];
    const { card, nemo } = frame;

    return (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {frame.flash && <div className="absolute inset-0 bg-paper opacity-80" />}

            {card && (
                <div
                    className="sticker absolute rounded-md bg-paper p-[3%]"
                    style={{
                        left: "50%",
                        top: `${card.y * 100}%`,
                        width: `${card.scale * 100}%`,
                        aspectRatio: aspect,
                        transform: `translate(-50%, -50%) rotate(${card.rotate}deg)`,
                    }}
                >
                    <div className="relative h-full w-full overflow-hidden bg-cream">
                        {photoUrl && (
                            <Image src={photoUrl} alt="" fill unoptimized sizes="80vw" className="object-cover" />
                        )}
                    </div>
                </div>
            )}

            {nemo && (
                <div
                    className="absolute bottom-0 left-1/2 w-[46%]"
                    style={{
                        // 화면 아래에서 올라온다. 1 을 넘으면 위로 뜬다. 기울기의 축은 발밑이다
                        transform: `translate(-50%, ${(1 - nemo.rise) * 100}%) rotate(${nemo.tilt}deg)`,
                        transformOrigin: "50% 100%",
                    }}
                >
                    <Nemo pose={nemo.pose} expression={nemo.expression} size={160} className="h-auto w-full" />
                </div>
            )}
        </div>
    );
}
