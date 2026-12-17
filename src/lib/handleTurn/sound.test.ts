import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
    DEFAULT_VOICE,
    DEFAULT_VOLUME,
    SOUNDS,
    VOICES,
    VOLUMES,
    isVoiceId,
    isVolumeId,
    soundPlan,
    tickProgress,
    type PlanPart,
    type SoundId,
    type SoundOptions,
    type SoundPlan,
    type VoiceId,
} from "./sound";

const IDS = SOUNDS.map((sound) => sound.id);
const VOICE_IDS = VOICES.map((voice) => voice.id);
const OPTION_SETS: SoundOptions[] = [
    {},
    { progress: 0 },
    { progress: 1, last: true },
    { progress: 0.5, jitter: 1 },
    { progress: 0.5, jitter: -1 },
    { progress: 0.3, back: true },
];

function everyPlan(check: (plan: SoundPlan, id: SoundId, voice: VoiceId, options: SoundOptions) => void) {
    for (const id of IDS) {
        for (const voice of VOICE_IDS) {
            for (const options of OPTION_SETS) check(soundPlan(id, voice, options), id, voice, options);
        }
    }
}

/** 어느 순간이든 겹쳐 울리는 조각의 세기를 모두 더한 값의 가장 큰 것(감쇠를 무시한 어림값) */
function peakGain(parts: readonly PlanPart[]): number {
    const edges = [...new Set(parts.map((part) => part.at))];
    return Math.max(
        ...edges.map((t) =>
            parts.filter((part) => part.at <= t && t < part.at + part.dur).reduce((sum, part) => sum + part.gain, 0),
        ),
    );
}

describe("소리 설계도", () => {
    it("모든 소리가 모든 소리 모양과 설정에서 비어 있지 않다", () => {
        everyPlan((plan) => expect(plan.parts.length).toBeGreaterThan(0));
    });

    it("시간·높이·세기가 쓸 수 있는 범위 안이다", () => {
        everyPlan((plan, id, voice) => {
            for (const part of plan.parts) {
                const label = `${id}/${voice}`;
                expect(part.at, label).toBeGreaterThanOrEqual(0);
                expect(part.dur, label).toBeGreaterThanOrEqual(6);
                expect(part.gain, label).toBeGreaterThan(0);
                expect(part.gain, label).toBeLessThanOrEqual(1);
                if (part.kind === "tone") {
                    expect(part.from, label).toBeGreaterThanOrEqual(20);
                    expect(part.from, label).toBeLessThanOrEqual(12000);
                    expect(part.to, label).toBeGreaterThanOrEqual(20);
                    expect(part.to, label).toBeLessThanOrEqual(12000);
                } else {
                    expect(part.freq, label).toBeGreaterThanOrEqual(20);
                    expect(part.freq, label).toBeLessThanOrEqual(12000);
                    expect(part.q, label).toBeGreaterThan(0);
                    if (part.freqTo !== undefined) {
                        expect(part.freqTo, label).toBeGreaterThanOrEqual(20);
                        expect(part.freqTo, label).toBeLessThanOrEqual(12000);
                    }
                }
            }
        });
    });

    it("겹쳐 울려도 세기의 합이 1을 넘지 않는다(소리가 깨지지 않게)", () => {
        everyPlan((plan, id, voice) => {
            expect(peakGain(plan.parts), `${id}/${voice}`).toBeLessThanOrEqual(1);
        });
    });

    it("길이는 설계도 안의 가장 늦은 끝과 같고, 아무 소리도 0.4초를 넘지 않는다", () => {
        everyPlan((plan, id, voice) => {
            const end = Math.max(...plan.parts.map((part) => part.at + part.dur));
            expect(plan.duration, `${id}/${voice}`).toBe(end);
            expect(plan.duration, `${id}/${voice}`).toBeLessThanOrEqual(400);
            expect(plan.id).toBe(id);
        });
    });

    it("같은 입력이면 같은 설계도다(무작위가 들어 있지 않다)", () => {
        expect(soundPlan("tick", "plastic", { progress: 0.4, jitter: 0.2 })).toEqual(
            soundPlan("tick", "plastic", { progress: 0.4, jitter: 0.2 }),
        );
    });
});

describe("딸깍(손잡이가 한 칸 돌 때)", () => {
    const first = (plan: SoundPlan) =>
        plan.parts.find((part) => part.kind === "tone") as Extract<PlanPart, { kind: "tone" }>;

    it("돌릴수록 높아진다 — 끝에서는 처음보다 28% 높다", () => {
        for (const voice of VOICE_IDS) {
            const low = first(soundPlan("tick", voice, { progress: 0 }));
            const high = first(soundPlan("tick", voice, { progress: 1 }));
            expect(high.from / low.from, voice).toBeCloseTo(1.28, 1);
        }
    });

    it("무작위(jitter)는 높이를 ±3%만 흔든다", () => {
        const base = first(soundPlan("tick", "plastic", { progress: 0.5 })).from;
        const up = first(soundPlan("tick", "plastic", { progress: 0.5, jitter: 1 })).from;
        const down = first(soundPlan("tick", "plastic", { progress: 0.5, jitter: -1 })).from;
        expect(up / base).toBeCloseTo(1.03, 2);
        expect(down / base).toBeCloseTo(0.97, 2);
        // 범위를 넘는 값은 잘라서 쓴다
        expect(first(soundPlan("tick", "plastic", { progress: 0.5, jitter: 9 })).from).toBe(up);
    });

    it("마지막 칸에는 낮은 몸통 소리가 더해지고, 뒤로 돌릴 때는 더해지지 않는다", () => {
        for (const voice of VOICE_IDS) {
            const normal = soundPlan("tick", voice, { progress: 1 });
            const last = soundPlan("tick", voice, { progress: 1, last: true });
            const backLast = soundPlan("tick", voice, { progress: 1, last: true, back: true });
            expect(last.parts.length, voice).toBe(normal.parts.length + 1);
            expect(backLast.parts.length, voice).toBe(normal.parts.length);
        }
    });

    it("뒤로 돌릴 때는 더 낮고 약하다", () => {
        const forward = soundPlan("tick", "plastic", { progress: 0.5 });
        const back = soundPlan("tick", "plastic", { progress: 0.5, back: true });
        expect(first(back).from).toBeLessThan(first(forward).from);
        expect(back.parts[0].gain).toBeLessThan(forward.parts[0].gain);
    });

    it("몇 번째 칸인지로 돌린 정도(0~1)를 셈한다", () => {
        expect(tickProgress(1, 4)).toBe(0);
        expect(tickProgress(2, 4)).toBeCloseTo(1 / 3, 9);
        expect(tickProgress(4, 4)).toBe(1);
        expect(tickProgress(1, 1)).toBe(0);
        expect(tickProgress(9, 4)).toBe(1);
        expect(tickProgress(-3, 4)).toBe(0);
    });
});

describe("소리 모양과 소리말", () => {
    it("소리 모양 세 가지가 있고 기본은 목록 안에 있다", () => {
        expect(VOICE_IDS).toEqual(["plastic", "wood", "chime"]);
        expect(VOICE_IDS).toContain(DEFAULT_VOICE);
        expect(isVoiceId("wood")).toBe(true);
        expect(isVoiceId("piano")).toBe(false);
        expect(isVoiceId(null)).toBe(false);
    });

    it("소리 크기는 작게·보통·크게이고 갈수록 커진다", () => {
        expect(Object.keys(VOLUMES)).toEqual(["small", "normal", "large"]);
        expect(VOLUMES.small.gain).toBeLessThan(VOLUMES.normal.gain);
        expect(VOLUMES.normal.gain).toBeLessThan(VOLUMES.large.gain);
        expect(VOLUMES.large.gain).toBeLessThanOrEqual(1);
        expect(isVolumeId(DEFAULT_VOLUME)).toBe(true);
        expect(isVolumeId("toString")).toBe(false);
        expect(isVolumeId(3)).toBe(false);
    });

    it("소리말은 결정 기록 0008 에 있는 낱말이다(철컥만 이 시험에서 처음 쓴다)", () => {
        const doc = readFileSync(join(process.cwd(), "docs/decisions/0008-character.md"), "utf8");
        for (const sound of SOUNDS) {
            if (sound.id === "locked") continue;
            expect(doc, sound.word).toContain(sound.word);
        }
    });

    it("각 소리마다 소리말과 나는 때가 적혀 있다", () => {
        expect(new Set(IDS).size).toBe(6);
        for (const sound of SOUNDS) {
            expect(sound.word).not.toBe("");
            expect(sound.when).not.toBe("");
        }
    });
});
