/*
 * 가챠 손잡이를 돌릴 때의 소리(#505) — 파일 없이 코드로 만든 짧은 소리의 설계도(plan)다.
 * 설계도는 순수한 값이라 화면 없이 테스트하고, 실제로 내는 일(Web Audio)은 soundBox.ts 가 한다.
 *
 * - 소리말은 결정 기록 0008 의 낱말을 따른다: 드르륵(손잡이), 짤랑(동전), 툭(캡슐이 떨어짐), 데굴데굴·톡(구르다 멈춤), 딸깍(캡슐이 열림).
 * - 소리 모양은 세 가지(플라스틱·나무·반짝)를 귀로 견주어 고르려고 둔다. 숫자는 모두 첫 짐작이다 — 휴대폰에서 듣고 고친다.
 *   고칠 때는 아래 표의 숫자만 바꾼다.
 * - 시간은 ms, 높이는 Hz, 세기(gain)는 0~1이다. 모든 부분은 1.5ms 만에 커졌다가 줄어든다(soundBox.ts).
 */

export type VoiceId = "plastic" | "wood" | "chime";

export interface VoiceInfo {
    id: VoiceId;
    title: string;
    summary: string;
}

export const VOICES: readonly VoiceInfo[] = [
    { id: "plastic", title: "플라스틱", summary: "가챠 캡슐처럼 가볍고 딱딱한 소리" },
    { id: "wood", title: "나무", summary: "낮고 둔한 소리. 시끄럽지 않아요" },
    { id: "chime", title: "반짝", summary: "맑은 종소리. 게임 같아요" },
];

export const DEFAULT_VOICE: VoiceId = "plastic";

export function isVoiceId(value: unknown): value is VoiceId {
    return VOICES.some((voice) => voice.id === value);
}

export type SoundId = "tick" | "coin" | "drop" | "land" | "open" | "locked";

export interface SoundInfo {
    id: SoundId;
    /** 결정 기록 0008 의 소리말 */
    word: string;
    /** 언제 나는가 */
    when: string;
}

export const SOUNDS: readonly SoundInfo[] = [
    { id: "coin", word: "짤랑", when: "크레딧을 넣을 때" },
    { id: "tick", word: "드르륵", when: "손잡이가 한 칸 돌 때" },
    { id: "drop", word: "툭", when: "캡슐이 떨어질 때" },
    { id: "land", word: "톡", when: "캡슐이 구르다 멈출 때" },
    { id: "open", word: "딸깍", when: "캡슐이 열릴 때" },
    { id: "locked", word: "철컥", when: "크레딧 없이 돌리려 할 때" },
];

export type Wave = "sine" | "triangle" | "square";
export type FilterKind = "bandpass" | "lowpass" | "highpass";

/** 높이가 있는 소리 한 조각 */
export interface TonePart {
    kind: "tone";
    at: number;
    dur: number;
    wave: Wave;
    from: number;
    to: number;
    gain: number;
}

/** 잡음(바람 소리 같은 것)을 걸러 낸 소리 한 조각. 딱·툭 하는 맛을 낸다 */
export interface NoisePart {
    kind: "noise";
    at: number;
    dur: number;
    filter: FilterKind;
    freq: number;
    /** 있으면 끝날 때 이 높이로 미끄러진다 */
    freqTo?: number;
    q: number;
    gain: number;
}

export type PlanPart = TonePart | NoisePart;

export interface SoundPlan {
    id: SoundId;
    /** 가장 늦게 끝나는 조각이 끝나는 때(ms) */
    duration: number;
    parts: PlanPart[];
}

export interface SoundOptions {
    /** 손잡이를 돌린 정도(0~1). 돌릴수록 소리가 조금씩 높아진다 */
    progress?: number;
    /** 마지막 칸인가 — 낮은 몸통 소리가 더해진다 */
    last?: boolean;
    /** 반복해도 기계 소리 같지 않게 하는 무작위(-1~1) */
    jitter?: number;
    /** 뒤로 돌려 걸쇠가 풀릴 때 — 낮고 약하다 */
    back?: boolean;
}

const tone = (at: number, dur: number, wave: Wave, from: number, to: number, gain: number): TonePart => ({
    kind: "tone",
    at,
    dur,
    wave,
    from,
    to,
    gain,
});
const noise = (
    at: number,
    dur: number,
    filter: FilterKind,
    freq: number,
    q: number,
    gain: number,
    freqTo?: number,
): NoisePart => ({ kind: "noise", at, dur, filter, freq, q, gain, ...(freqTo === undefined ? {} : { freqTo }) });

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number) => Math.round(value * 100) / 100;

function finish(id: SoundId, parts: PlanPart[]): SoundPlan {
    return { id, duration: Math.max(...parts.map((part) => part.at + part.dur)), parts };
}

/** 손잡이가 한 칸 돌 때 — 딸깍하는 짧은 소리. 돌릴수록 높아진다 */
function tickParts(voice: VoiceId, { progress = 0, last = false, jitter = 0, back = false }: SoundOptions): PlanPart[] {
    const pitch = (1 + 0.28 * clamp(progress, 0, 1)) * (1 + 0.03 * clamp(jitter, -1, 1)) * (back ? 0.8 : 1);
    const level = back ? 0.7 : 1;
    const p = (hz: number) => round(hz * pitch);
    const g = (gain: number) => round(gain * level);
    switch (voice) {
        case "plastic":
            return [
                noise(0, 16, "bandpass", p(3400), 1.4, g(0.42)),
                tone(0, 38, "triangle", p(640), p(340), g(0.24)),
                ...(last && !back ? [tone(0, 80, "sine", 200, 120, 0.26)] : []),
            ];
        case "wood":
            return [
                noise(0, 20, "bandpass", p(1500), 0.9, g(0.34)),
                tone(0, 56, "sine", p(340), p(200), g(0.3)),
                ...(last && !back ? [tone(0, 90, "sine", 150, 95, 0.26)] : []),
            ];
        case "chime":
            return [
                tone(0, 80, "sine", p(1760), p(1740), g(0.2)),
                tone(0, 45, "sine", p(4900), p(4800), g(0.07)),
                noise(0, 7, "highpass", 6500, 0.7, g(0.1)),
                ...(last && !back ? [tone(0, 140, "sine", 880, 870, 0.22)] : []),
            ];
    }
}

/** 크레딧(동전)이 들어갈 때 — 쇠붙이 두 번 */
function coinParts(voice: VoiceId): PlanPart[] {
    switch (voice) {
        case "plastic":
            return [
                tone(0, 70, "sine", 2600, 2500, 0.2),
                tone(0, 60, "triangle", 3900, 3800, 0.08),
                tone(55, 90, "sine", 3300, 3200, 0.2),
                noise(0, 8, "highpass", 7000, 0.7, 0.08),
            ];
        case "wood":
            return [tone(0, 80, "sine", 2100, 2000, 0.2), tone(60, 100, "sine", 2700, 2600, 0.18)];
        case "chime":
            return [tone(0, 120, "sine", 2349, 2349, 0.18), tone(70, 160, "sine", 3136, 3136, 0.18)];
    }
}

/** 캡슐이 떨어져 바닥에 닿을 때 — 툭 */
function dropParts(voice: VoiceId): PlanPart[] {
    switch (voice) {
        case "plastic":
            return [
                noise(0, 70, "lowpass", 1100, 0.8, 0.45),
                tone(0, 120, "sine", 220, 90, 0.42),
                tone(0, 60, "triangle", 1250, 900, 0.12),
            ];
        case "wood":
            return [noise(0, 80, "lowpass", 700, 0.7, 0.42), tone(0, 140, "sine", 150, 80, 0.5)];
        case "chime":
            return [
                tone(0, 180, "sine", 880, 880, 0.24),
                tone(70, 200, "sine", 1320, 1320, 0.2),
                noise(0, 45, "lowpass", 900, 0.7, 0.22),
            ];
    }
}

/** 한 번 튀었다가 내려앉아 굴러가 멈출 때 — 톡, 그리고 데굴 */
function landParts(voice: VoiceId): PlanPart[] {
    switch (voice) {
        case "plastic":
            return [
                tone(0, 40, "triangle", 1500, 1100, 0.2),
                tone(0, 70, "sine", 260, 150, 0.26),
                noise(45, 130, "bandpass", 1700, 1, 0.1, 900),
            ];
        case "wood":
            return [tone(0, 70, "sine", 240, 150, 0.34), noise(45, 140, "bandpass", 1100, 0.9, 0.09, 700)];
        case "chime":
            return [tone(0, 280, "sine", 1760, 1760, 0.2), tone(60, 220, "sine", 2349, 2349, 0.12)];
    }
}

/** 캡슐이 열릴 때 — 딸깍 두 번 */
function openParts(voice: VoiceId): PlanPart[] {
    switch (voice) {
        case "plastic":
            return [
                noise(0, 12, "bandpass", 2800, 1.2, 0.4),
                tone(0, 30, "triangle", 900, 520, 0.22),
                noise(70, 10, "bandpass", 3600, 1.2, 0.28),
                tone(70, 28, "triangle", 1200, 700, 0.16),
            ];
        case "wood":
            return [
                noise(0, 14, "bandpass", 1500, 1, 0.34),
                tone(0, 40, "sine", 380, 230, 0.3),
                noise(70, 12, "bandpass", 1900, 1, 0.24),
                tone(70, 34, "sine", 460, 290, 0.2),
            ];
        case "chime":
            return [
                noise(0, 8, "highpass", 6000, 0.7, 0.1),
                tone(0, 140, "sine", 1319, 1319, 0.2),
                tone(80, 240, "sine", 1760, 1760, 0.2),
            ];
    }
}

/** 크레딧 없이 손잡이를 돌리려 할 때 — 걸려서 안 돈다. 모든 소리 모양이 같다 */
function lockedParts(): PlanPart[] {
    return [tone(0, 40, "sine", 140, 100, 0.3), noise(0, 14, "lowpass", 600, 0.7, 0.25)];
}

/** 소리 하나의 설계도 */
export function soundPlan(id: SoundId, voice: VoiceId = DEFAULT_VOICE, options: SoundOptions = {}): SoundPlan {
    switch (id) {
        case "tick":
            return finish(id, tickParts(voice, options));
        case "coin":
            return finish(id, coinParts(voice));
        case "drop":
            return finish(id, dropParts(voice));
        case "land":
            return finish(id, landParts(voice));
        case "open":
            return finish(id, openParts(voice));
        case "locked":
            return finish(id, lockedParts());
    }
}

/** 한 번 칸을 지날 때의 높이 — 마지막 칸이 가장 높다. 칸이 하나면 0 */
export function tickProgress(index: number, total: number): number {
    return total <= 1 ? 0 : clamp((index - 1) / (total - 1), 0, 1);
}

/** 크기(작게·보통·크게)를 전체 소리 크기로 */
export const VOLUMES = {
    small: { title: "작게", gain: 0.4 },
    normal: { title: "보통", gain: 0.75 },
    large: { title: "크게", gain: 1 },
} as const;

export type VolumeId = keyof typeof VOLUMES;

export const DEFAULT_VOLUME: VolumeId = "normal";

export function isVolumeId(value: unknown): value is VolumeId {
    return typeof value === "string" && Object.prototype.hasOwnProperty.call(VOLUMES, value);
}
