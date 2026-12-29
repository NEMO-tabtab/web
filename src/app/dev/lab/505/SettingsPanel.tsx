"use client";

import { useEffect, useRef, useState } from "react";

import { Checkbox, Chip, Section, Text } from "@/components/common";
import { hapticsSupported } from "@/lib/handleTurn/haptics";
import { SOUNDS, VOICES, VOLUMES, tickProgress, type SoundId } from "@/lib/handleTurn/sound";
import { SoundBox } from "@/lib/handleTurn/soundBox";

import type { Prefs } from "./storage";
import type { Feedback } from "./useFeedback";

interface DeviceInfo {
    vibrate: boolean;
    audio: boolean;
    coarse: boolean;
    touchPoints: number;
    screen: string;
}

const ms = (seconds: number | null) => (seconds === null ? "알 수 없어요" : `${Math.round(seconds * 1000)}ms`);

/** 한 번에 이어서 들어 보는 순서 — 크레딧을 넣고, 손잡이가 네 번 돌고, 캡슐이 떨어져 멈추고 열린다 */
const SEQUENCE: { at: number; id: SoundId; index?: number }[] = [
    { at: 0, id: "coin" },
    { at: 500, id: "tick", index: 1 },
    { at: 750, id: "tick", index: 2 },
    { at: 1000, id: "tick", index: 3 },
    { at: 1250, id: "tick", index: 4 },
    { at: 1330 + 395, id: "drop" },
    { at: 1330 + 638, id: "land" },
    { at: 1330 + 1100, id: "open" },
];

/**
 * 소리·진동을 켜고 고르고 들어 보는 곳(#505). 소리는 기본이 꺼짐이다 — 켜면 이 시험 화면 안에서만 난다.
 * 소리 모양 세 가지는 귀로 견주어 고르려고 둔 것이라, 휴대폰에서 직접 들어 보고 정해 주세요.
 */
export function SettingsPanel({
    prefs,
    onChange,
    feedback,
}: {
    prefs: Prefs;
    onChange: (patch: Partial<Prefs>) => void;
    feedback: Feedback;
}) {
    const [device, setDevice] = useState<DeviceInfo | null>(null);
    const timers = useRef<number[]>([]);

    useEffect(() => {
        setDevice({
            vibrate: hapticsSupported(),
            audio: SoundBox.supported(),
            coarse: window.matchMedia("(pointer: coarse)").matches,
            touchPoints: navigator.maxTouchPoints ?? 0,
            screen: `${window.innerWidth}×${window.innerHeight} (배율 ${window.devicePixelRatio})`,
        });
        const pending = timers.current;
        return () => {
            pending.splice(0).forEach((id) => window.clearTimeout(id));
        };
    }, []);

    const hear = (id: SoundId) => {
        feedback.unlock();
        if (id === "tick") {
            // 손잡이는 한 칸씩 높아지며 네 번 난다
            [1, 2, 3, 4].forEach((index, i) =>
                timers.current.push(
                    window.setTimeout(
                        () =>
                            feedback.play("tick", { force: true, progress: tickProgress(index, 4), last: index === 4 }),
                        i * 230,
                    ),
                ),
            );
            return;
        }
        feedback.play(id, { force: true });
    };

    const hearAll = () => {
        feedback.unlock();
        timers.current.splice(0).forEach((id) => window.clearTimeout(id));
        for (const beat of SEQUENCE) {
            timers.current.push(
                window.setTimeout(
                    () =>
                        feedback.play(beat.id, {
                            force: true,
                            ...(beat.id === "tick" && beat.index
                                ? { progress: tickProgress(beat.index, 4), last: beat.index === 4 }
                                : {}),
                        }),
                    beat.at,
                ),
            );
        }
    };

    const latency = feedback.latency();

    return (
        <Section title="소리와 진동" description="소리는 기본이 꺼짐이에요. 켜면 이 시험 화면 안에서만 나요.">
            <div className="space-y-4">
                <div className="space-y-1.5" role="group" aria-label="소리 켜기">
                    <Text size="xs" weight="bold">
                        소리
                    </Text>
                    <div className="flex flex-wrap gap-2">
                        <Chip selected={!prefs.sound} onClick={() => onChange({ sound: false })}>
                            끔
                        </Chip>
                        <Chip
                            selected={prefs.sound}
                            onClick={() => {
                                // 소리는 사람이 누르는 순간에 켜야 브라우저가 막지 않는다
                                feedback.unlock();
                                onChange({ sound: true });
                                feedback.play("tick", { force: true, progress: 0.5 });
                            }}
                        >
                            켬
                        </Chip>
                    </div>
                </div>

                <div className="space-y-1.5" role="group" aria-label="소리 모양">
                    <Text size="xs" weight="bold">
                        소리 모양
                    </Text>
                    <div className="flex flex-wrap gap-2">
                        {VOICES.map((voice) => (
                            <Chip
                                key={voice.id}
                                selected={prefs.voice === voice.id}
                                onClick={() => {
                                    feedback.unlock();
                                    onChange({ voice: voice.id });
                                    // 고르는 순간 그 모양으로 한 번 들려준다
                                    window.setTimeout(() => feedback.play("tick", { force: true, progress: 0.5 }), 0);
                                }}
                            >
                                {voice.title}
                            </Chip>
                        ))}
                    </div>
                    <Text size="xs" tone="muted">
                        {VOICES.find((voice) => voice.id === prefs.voice)?.summary}
                    </Text>
                </div>

                <div className="space-y-1.5" role="group" aria-label="소리 크기">
                    <Text size="xs" weight="bold">
                        소리 크기
                    </Text>
                    <div className="flex flex-wrap gap-2">
                        {(Object.keys(VOLUMES) as (keyof typeof VOLUMES)[]).map((id) => (
                            <Chip key={id} selected={prefs.volume === id} onClick={() => onChange({ volume: id })}>
                                {VOLUMES[id].title}
                            </Chip>
                        ))}
                    </div>
                </div>

                <div className="space-y-2">
                    <Checkbox
                        label="진동"
                        checked={prefs.haptics}
                        onChange={(event) => {
                            onChange({ haptics: event.target.checked });
                        }}
                    />
                    <Checkbox
                        label="소리말 글자 보이기 (드르륵·툭 같은 말)"
                        checked={prefs.words}
                        onChange={(event) => onChange({ words: event.target.checked })}
                    />
                </div>

                <div className="space-y-1.5" role="group" aria-label="소리 들어 보기">
                    <Text size="xs" weight="bold">
                        들어 보기 (설정과 상관없이 나요)
                    </Text>
                    <div className="flex flex-wrap gap-2">
                        {SOUNDS.map((sound) => (
                            <Chip key={sound.id} as="button" onClick={() => hear(sound.id)} title={sound.when}>
                                {sound.word}
                            </Chip>
                        ))}
                        <Chip onClick={hearAll}>처음부터 끝까지</Chip>
                    </div>
                    <Text size="xs" tone="muted">
                        {SOUNDS.map((sound) => `${sound.word}: ${sound.when}`).join(" · ")}
                    </Text>
                </div>

                <details className="rounded-xl border border-line bg-cream px-4 py-3 text-sm">
                    <summary className="cursor-pointer font-bold">이 기기에서 되는 것</summary>
                    <ul className="mt-2 list-disc space-y-0.5 pl-5 text-ink-soft">
                        <li>
                            진동:{" "}
                            {device ? (device.vibrate ? "지원해요" : "지원하지 않아요(아이폰은 보통 안 돼요)") : "…"}
                        </li>
                        <li>소리 장치: {device ? (device.audio ? "있어요" : "없어요") : "…"}</li>
                        <li>
                            소리 상태: {feedback.audioState === "none" ? "아직 켜지 않았어요" : feedback.audioState}
                            {feedback.audioState === "suspended" ? " (화면을 한 번 더 누르면 깨어나요)" : ""}
                        </li>
                        <li>
                            소리 지연: 기본 {ms(latency.base)} · 스피커까지 {ms(latency.output)}
                        </li>
                        <li>
                            손가락 화면: {device ? (device.coarse ? "예" : "아니요(마우스)") : "…"} · 동시에 닿는 점{" "}
                            {device?.touchPoints ?? "…"}개
                        </li>
                        <li>화면: {device?.screen ?? "…"}</li>
                        <li>무음 스위치나 방해 금지 모드를 켜 두면 소리가 안 날 수 있어요.</li>
                    </ul>
                </details>
            </div>
        </Section>
    );
}
