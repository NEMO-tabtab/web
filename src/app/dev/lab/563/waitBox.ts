/*
 * 파일을 받는 동안 네모 상자를 치는 시험(#563)의 셈. 화면 없이 시험할 수 있게 여기에 모은다.
 *
 * - 받는 것은 흉내다. 진짜 파일을 받지 않고, 시작한 뒤 지난 시간으로 받은 비율을 셈한다.
 * - 상자를 친 횟수는 받는 속도와 열리는 때를 바꾸지 못한다. 받은 비율을 셈하는 함수는 친 횟수를 받지 않는다.
 *   크레딧 때문에 기다림이 길어지거나 짧아지는 일이 없게 하려는 것이다.
 * - 크레딧은 모의다. 진짜 크레딧은 서버가 가지고, 앱은 친 횟수만 알리며 서버가 상한을 건다(결정 기록 0006).
 */

import type { ExpressionId } from "@/lib/nemo/expressions";
import type { PoseId } from "@/lib/nemo/poses";

/** 받는 파일의 크기(MB) — 물건을 오리는 파일을 모두 합친 값. 시험 화면은 이 크기를 흉내만 낸다 */
export const TOTAL_MB = 61;

/** 받는 데 걸리는 시간(초) */
export const DURATION_CHOICES = [15, 30, 60] as const;
export type DurationS = (typeof DURATION_CHOICES)[number];
export const DEFAULT_DURATION: DurationS = 30;

/** 몇 번 치면 크레딧 하나 */
export const TAPS_PER_CREDIT_CHOICES = [5, 10, 20] as const;
export type TapsPerCredit = (typeof TAPS_PER_CREDIT_CHOICES)[number];
export const DEFAULT_TAPS_PER_CREDIT: TapsPerCredit = 10;

/** 한 번 받는 동안 받을 수 있는 크레딧의 상한 */
export const CAP_CHOICES = [1, 3, 5] as const;
export type CreditCap = (typeof CAP_CHOICES)[number];
export const DEFAULT_CAP: CreditCap = 3;

/** 멈춤 흉내: 받는 시간의 40% 지점에서 6초 멈췄다가 이어 받는다 */
export const STALL = { at: 0.4, ms: 6000 } as const;

export interface DownloadPlan {
    durationMs: number;
    /** 중간에 한 번 멈췄다 이어 받는가 */
    stall: boolean;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** 멈춤이 시작되는 때(시작한 뒤 ms) */
const stallStart = (plan: DownloadPlan) => plan.durationMs * STALL.at;

/**
 * 시작한 뒤 지난 시간(ms)으로 받은 비율(0~1)을 셈한다.
 * 친 횟수는 받지 않는다 — 상자를 쳐도 빨리 받거나 늦게 열리지 않는다.
 */
export function progressAt(elapsedMs: number, plan: DownloadPlan): number {
    if (!(elapsedMs > 0) || plan.durationMs <= 0) return elapsedMs > 0 ? 1 : 0;
    const start = stallStart(plan);
    if (!plan.stall || elapsedMs <= start) return clamp01(elapsedMs / plan.durationMs);
    if (elapsedMs <= start + STALL.ms) return STALL.at;
    return clamp01((elapsedMs - STALL.ms) / plan.durationMs);
}

/** 지금 멈춰 있는가 */
export function isStalled(elapsedMs: number, plan: DownloadPlan): boolean {
    if (!plan.stall) return false;
    const start = stallStart(plan);
    return elapsedMs > start && elapsedMs <= start + STALL.ms;
}

/** 다 받기까지 걸리는 시간(ms). 멈춤이 있으면 그만큼 길다 */
export function totalMs(plan: DownloadPlan): number {
    return plan.durationMs + (plan.stall ? STALL.ms : 0);
}

/** 남은 시간(초, 올림). 멈춰 있는 동안에도 멈춤이 끝나는 때까지 셈한다 */
export function secondsLeft(elapsedMs: number, plan: DownloadPlan): number {
    return Math.max(0, Math.ceil((totalMs(plan) - Math.max(0, elapsedMs)) / 1000));
}

/** 받은 크기(MB, 소수 첫째 자리) */
export function receivedMb(progress: number): number {
    return Math.round(TOTAL_MB * clamp01(progress) * 10) / 10;
}

/** waiting 받는 중(상자가 닫혀 있다) → open 다 받았다(상자가 열린다) */
export type BoxPhase = "waiting" | "open";

export function phaseAt(elapsedMs: number, plan: DownloadPlan): BoxPhase {
    return progressAt(elapsedMs, plan) >= 1 ? "open" : "waiting";
}

export interface CreditRule {
    tapsPerCredit: number;
    cap: number;
}

/** 친 횟수로 받을 크레딧. 상한을 넘지 않는다 */
export function creditsFor(taps: number, rule: CreditRule): number {
    if (!(taps > 0) || rule.tapsPerCredit <= 0 || rule.cap <= 0) return 0;
    return Math.min(rule.cap, Math.floor(taps / rule.tapsPerCredit));
}

/** 상한까지 다 받았는가 */
export function isCapped(taps: number, rule: CreditRule): boolean {
    return rule.cap > 0 && creditsFor(taps, rule) >= rule.cap;
}

/** 다음 크레딧까지 더 쳐야 하는 횟수. 상한까지 받았으면 null */
export function tapsToNext(taps: number, rule: CreditRule): number | null {
    if (rule.cap <= 0 || rule.tapsPerCredit <= 0 || isCapped(taps, rule)) return null;
    const done = Math.max(0, Math.floor(taps));
    return rule.tapsPerCredit - (done % rule.tapsPerCredit);
}

/** 이번에 친 것으로 크레딧이 하나 늘었는가 — '+1'을 띄우는 때 */
export function crossedCredit(before: number, after: number, rule: CreditRule): boolean {
    return creditsFor(after, rule) > creditsFor(before, rule);
}

/** 상자를 한 번 친다. 받는 중일 때만 센다 — 열린 뒤에 친 것은 크레딧이 되지 않는다 */
export function countTap(taps: number, phase: BoxPhase): number {
    return phase === "waiting" ? taps + 1 : taps;
}

export interface SettleInput {
    taps: number;
    rule: CreditRule;
    /** 로그인했는가(모의). 크레딧은 로그인한 사람만 갖는다 */
    signedIn: boolean;
    /** 계정마다 처음 한 번만 주는가 */
    onceOnly: boolean;
    /** 이 계정이 상자 크레딧을 이미 받았는가 */
    alreadyRewarded: boolean;
}

export type SettleReason = "ok" | "signedOut" | "already";

/** 크레딧을 받을 수 있는 상태인가. 받을 수 없으면 화면에 크레딧 칸을 그리지 않는다 */
export function canEarn(input: Pick<SettleInput, "signedIn" | "onceOnly" | "alreadyRewarded">): boolean {
    return input.signedIn && !(input.onceOnly && input.alreadyRewarded);
}

/**
 * 다 받았을 때 서버에 알리고 받는 값(모의). 앱은 친 횟수만 알리고, 서버가 상한을 걸어 크레딧을 정한다.
 * 이 시험 화면에서는 이 함수가 서버를 흉내 낸다.
 */
export function settle(input: SettleInput): { credits: number; reason: SettleReason } {
    if (!input.signedIn) return { credits: 0, reason: "signedOut" };
    if (input.onceOnly && input.alreadyRewarded) return { credits: 0, reason: "already" };
    return { credits: creditsFor(input.taps, input.rule), reason: "ok" };
}

/** 친 뒤 놀란 얼굴을 보이는 시간(ms) */
export const SURPRISE_MS = 350;
/** 치지 않고 이만큼 지나면 다시 졸린다(ms) */
export const DOZE_MS = 2500;
/** 열린 직후 신난 얼굴을 보이는 시간(ms) */
export const OPEN_CHEER_MS = 900;

export interface BoxLook {
    pose: PoseId;
    /** 주지 않으면 자세에 딸린 표정 */
    expression?: ExpressionId;
}

/**
 * 네모의 모습. 받는 동안은 닫힌 상자, 다 받으면 속을 연 상자다(정해진 자세만 쓴다 — U8).
 * - 받는 중, 아직 치지 않았거나 한동안 치지 않음: 잠(졸림)
 * - 막 쳤음: 서 있기 + 깜짝
 * - 그 뒤: 서 있기 + 기대(열리기를 기다린다). '집중'은 맞은 뒤에 보면 언짢아 보여 쓰지 않는다
 * - 다 받음: 텅(속을 열어 보인다) + 신남 → 기쁨
 */
export function boxLook(input: { phase: BoxPhase; sinceTapMs: number | null; sinceOpenMs: number | null }): BoxLook {
    if (input.phase === "open") {
        const cheering = input.sinceOpenMs !== null && input.sinceOpenMs < OPEN_CHEER_MS;
        return { pose: "empty", expression: cheering ? "excited" : "happy" };
    }
    if (input.sinceTapMs === null || input.sinceTapMs >= DOZE_MS) return { pose: "sleep" };
    if (input.sinceTapMs < SURPRISE_MS) return { pose: "stand", expression: "surprised" };
    return { pose: "stand", expression: "expect" };
}
