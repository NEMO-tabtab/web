"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { hapticFor, vibrate } from "@/lib/handleTurn/haptics";
import { makeRandom } from "@/lib/handleTurn/pull";
import {
    VOLUMES,
    soundPlan,
    type SoundId,
    type SoundOptions,
    type VoiceId,
    type VolumeId,
} from "@/lib/handleTurn/sound";
import { SoundBox, type LatencyInfo } from "@/lib/handleTurn/soundBox";

export interface FeedbackPrefs {
    sound: boolean;
    voice: VoiceId;
    volume: VolumeId;
    haptics: boolean;
}

export interface PlayOptions extends SoundOptions {
    /** 설정에서 꺼 두었어도 낸다 — 사용자가 '들어 보기'를 눌렀을 때 */
    force?: boolean;
}

export interface Feedback {
    /** 소리와 진동을 낸다. 켜 둔 것만(`force` 면 모두) */
    play: (id: SoundId, options?: PlayOptions) => void;
    /** 화면을 누르는 순간에 부른다 — 브라우저가 사람이 누르기 전에는 소리를 막는다 */
    unlock: () => boolean;
    /** 소리 장치의 상태("none" 은 아직 만들지 않음) */
    audioState: string;
    /** 소리가 나기까지 걸리는 시간 */
    latency: () => LatencyInfo;
}

/** 소리·진동을 한 곳에서 낸다(#505). 화면은 '무슨 일이 일어났는가'만 알리면 된다 */
export function useFeedback(prefs: FeedbackPrefs): Feedback {
    const boxRef = useRef<SoundBox | null>(null);
    const jitter = useRef(makeRandom(505));
    const prefsRef = useRef(prefs);
    const [audioState, setAudioState] = useState("none");

    useEffect(() => {
        prefsRef.current = prefs;
    });

    useEffect(() => {
        const box = (boxRef.current ??= new SoundBox());
        return () => {
            box.close();
            boxRef.current = null;
        };
    }, []);

    useEffect(() => {
        boxRef.current?.setVolume(VOLUMES[prefs.volume].gain);
    }, [prefs.volume]);

    const unlock = useCallback(() => {
        const box = boxRef.current;
        if (!box) return false;
        const ok = box.unlock();
        box.setVolume(VOLUMES[prefsRef.current.volume].gain);
        setAudioState(box.state);
        return ok;
    }, []);

    const play = useCallback((id: SoundId, { force = false, ...options }: PlayOptions = {}) => {
        const current = prefsRef.current;
        if (current.sound || force) {
            const box = boxRef.current;
            if (box) {
                box.unlock();
                box.play(soundPlan(id, current.voice, { jitter: jitter.current() * 2 - 1, ...options }));
                // 처음 켤 때나 멈췄다 깨어날 때만 상태가 바뀌어 다시 그려진다
                setAudioState((before) => (before === box.state ? before : box.state));
            }
        }
        if (current.haptics || force) vibrate(hapticFor(id, { last: options.last, back: options.back }));
    }, []);

    const latency = useCallback(() => boxRef.current?.latency() ?? { base: null, output: null, sampleRate: null }, []);

    return { play, unlock, audioState, latency };
}
