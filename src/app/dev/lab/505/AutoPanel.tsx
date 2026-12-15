"use client";

import { useEffect, useRef, useState } from "react";

import { Button, Card, Checkbox, Section, Text } from "@/components/common";
import { NemoFace } from "@/components/NemoFace";
import { GachaPull } from "@/components/machine/GachaPull";
import { autoBeats } from "@/lib/handleTurn/beats";
import { tickProgress } from "@/lib/handleTurn/sound";

import type { Feedback } from "./useFeedback";

/** 앱에서 반응 카드가 기계가 돈 뒤에 네모를 뛰게 하는 때(ms) — PullResultCard 의 PULL_MS */
const HOP_AFTER_MS = 1500;

/**
 * 지금의 모습(#244) — 빠른 등록을 마치면 기계가 혼자 돌고 캡슐이 나온다. 앱의 부품(`GachaPull`)을 그대로 쓴다.
 * 손으로 돌리는 것은 빠른 등록에 넣지 않고 가챠에 따로 들르게 하므로(2026-12-16), 이 모습은 앱에 그대로 남는다.
 * 비교하려고 둔 칸이다. '소리와 진동도 내 보기'를 켜면 같은 박자에 같은 소리·진동이 나서,
 * 손으로 돌리는 것과 소리만 얹은 것을 따로 견줄 수 있다.
 */
export function AutoPanel({ feedback }: { feedback: Feedback }) {
    const [round, setRound] = useState(0);
    const [withFeedback, setWithFeedback] = useState(false);
    const timers = useRef<number[]>([]);

    useEffect(() => {
        const pending = timers.current;
        return () => {
            pending.splice(0).forEach((id) => window.clearTimeout(id));
        };
    }, []);

    const replay = () => {
        timers.current.splice(0).forEach((id) => window.clearTimeout(id));
        feedback.unlock();
        setRound((value) => value + 1);
        if (!withFeedback) return;
        for (const beat of autoBeats()) {
            if (beat.kind === "end") continue;
            timers.current.push(
                window.setTimeout(() => {
                    if (beat.kind === "tick") {
                        feedback.play("tick", {
                            force: true,
                            progress: tickProgress(beat.index ?? 1, 4),
                            last: beat.last,
                        });
                    } else {
                        feedback.play(beat.kind === "impact" ? "drop" : "land", { force: true });
                    }
                }, beat.at),
            );
        }
    };

    return (
        <Section
            title="지금 — 혼자 도는 기계"
            description="빠른 등록을 마치면 이렇게 기계가 혼자 돌아요(이 모습은 그대로 두어요). 위의 손으로 돌리는 것과 견주어 보세요."
        >
            <Card padding="sm" className="space-y-3">
                <div className="flex items-center gap-3">
                    <GachaPull key={`pull-${round}`} size={68} className="shrink-0" />
                    <span key={`hop-${round}`} className="hop shrink-0" style={{ animationDelay: `${HOP_AFTER_MS}ms` }}>
                        <NemoFace size={56} />
                    </span>
                    <div className="min-w-0">
                        <p className="break-keep font-display text-xl leading-snug">새 종류예요!</p>
                        <p className="mt-0.5 text-[13px] font-bold text-ink-soft">지금까지 3개 기록했어요.</p>
                    </div>
                </div>
            </Card>
            <div className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" size="sm" onClick={replay}>
                    다시 보기
                </Button>
                <Checkbox
                    label="소리와 진동도 내 보기"
                    checked={withFeedback}
                    onChange={(event) => setWithFeedback(event.target.checked)}
                />
            </div>
            <Text size="xs" tone="muted">
                앱의 반응 카드에서는 기계가 이만큼 작아서 손잡이가 손가락보다 훨씬 작아요. 손으로 돌리는 기계는 빠른
                등록에 넣지 않고 가챠 화면에 크게 따로 둘 거예요 — 위에서 기계 크기를 바꿔 가며 어느 정도가 편한지 봐
                주세요.
            </Text>
        </Section>
    );
}
