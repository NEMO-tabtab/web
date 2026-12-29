"use client";

import { useRef, useState } from "react";

import { Nemo } from "@/components/nemo/Nemo";
import { cn } from "@/lib/cn";

import { INTRO_CARDS, type IntroArt } from "./steps";

/*
 * 처음 열 때의 짧은 소개(#562). 세 장 이내, 언제든 건너뛸 수 있다. 옆으로 밀어도 넘어간다.
 * 카드마다 네모를 한 번 세우고(U8, '첫 화면'의 손 흔들기·'사진으로 등록'의 사진 찍기), 상황은 옆의 글이 말한다.
 */

function Art({ art }: { art: IntroArt }) {
    if (art === "wave") return <Nemo pose="wave" size={128} />;
    if (art === "snap") return <Nemo pose="snap" size={128} />;
    return <Nemo pose="stand" expression="wink" size={128} />;
}

export interface IntroProps {
    /** 소개를 닫는다(끝까지 봤든 건너뛰었든 본 것으로 적는다) */
    onClose: () => void;
    /** 마지막 카드에서 견본으로 연습하기를 고른다 */
    onPractice: () => void;
}

export function Intro({ onClose, onPractice }: IntroProps) {
    const [index, setIndex] = useState(0);
    const startX = useRef<number | null>(null);
    const card = INTRO_CARDS[index];
    const last = index === INTRO_CARDS.length - 1;

    const go = (next: number) => setIndex(Math.min(INTRO_CARDS.length - 1, Math.max(0, next)));

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label="사용법 소개"
            className="absolute inset-0 z-30 flex flex-col bg-paper"
            onPointerDown={(event) => {
                startX.current = event.clientX;
            }}
            onPointerUp={(event) => {
                if (startX.current === null) return;
                const moved = event.clientX - startX.current;
                startX.current = null;
                if (Math.abs(moved) < 48) return;
                go(index + (moved < 0 ? 1 : -1));
            }}
        >
            <div className="flex justify-end px-2 pt-2">
                <button
                    type="button"
                    onClick={onClose}
                    className="min-h-11 rounded-full px-4 text-sm font-bold text-ink-soft underline underline-offset-2 focus-visible:outline-3 focus-visible:outline-ink"
                >
                    건너뛰기
                </button>
            </div>

            <div
                key={card.id}
                className="toast-pop flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center"
            >
                <Art art={card.art} />
                <div className="space-y-2">
                    <h3 className="font-display text-xl font-bold leading-snug text-ink">{card.title}</h3>
                    <p className="text-base leading-relaxed text-ink-soft">{card.text}</p>
                </div>
            </div>

            <div className="space-y-3 px-5 pb-5">
                <div className="flex justify-center gap-2" aria-label={`${INTRO_CARDS.length}장 중 ${index + 1}번째`}>
                    {INTRO_CARDS.map((each, at) => (
                        <button
                            key={each.id}
                            type="button"
                            aria-label={`${at + 1}번째 카드`}
                            aria-current={at === index ? "step" : undefined}
                            onClick={() => go(at)}
                            className="flex size-11 items-center justify-center focus-visible:outline-3 focus-visible:outline-ink"
                        >
                            <span
                                className={cn(
                                    "block h-2.5 rounded-full border-2 border-ink transition-all motion-reduce:transition-none",
                                    at === index ? "w-6 bg-ink" : "w-2.5 bg-paper",
                                )}
                            />
                        </button>
                    ))}
                </div>
                {last ? (
                    <div className="space-y-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="sticker sticker-press flex min-h-12 w-full items-center justify-center rounded-nemo bg-ink font-display text-lg font-bold text-paper focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        >
                            시작하기
                        </button>
                        <button
                            type="button"
                            onClick={onPractice}
                            className="sticker sticker-press flex min-h-12 w-full items-center justify-center rounded-nemo bg-paper text-base font-bold text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        >
                            견본 사진으로 연습해 보기
                        </button>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => go(index + 1)}
                        className="sticker sticker-press flex min-h-12 w-full items-center justify-center rounded-nemo bg-ink font-display text-lg font-bold text-paper focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        다음
                    </button>
                )}
            </div>
        </div>
    );
}
