import {
    COST_CHOICES,
    DEFAULT_COST,
    DEFAULT_EARN,
    EARN_CHOICES,
    parseBalance,
    parseOwned,
    type EarnedToday,
    type Owned,
} from "@/lib/handleTurn/pull";
import {
    DEFAULT_VOICE,
    DEFAULT_VOLUME,
    isVoiceId,
    isVolumeId,
    type VoiceId,
    type VolumeId,
} from "@/lib/handleTurn/sound";
import { DEFAULT_TURN, NOTCH_CHOICES, TURN_CHOICES } from "@/lib/handleTurn/turn";

import { ITEM_IDS } from "./items";

/*
 * 시험 화면의 설정과 기록(#505). 사용자의 기록 저장소(`@/lib/db`)는 건드리지 않고(E4),
 * 이 기기의 localStorage 한 칸에만 적는다. 서버로 보내지 않는다. 화면의 '지우기'가 이 칸을 비운다.
 * 크레딧 잔액·모은 가챠 수·모은 도감 카드도 모의다 — 진짜 크레딧(서버가 가진다, 결정 기록 0006)과 아무 관계가 없다.
 * 도감은 이 기기에만 남는다(서버에 없다).
 */

export const STORAGE_KEY = "nemo-lab:handle-turn:v1";

export const SIZE_CHOICES = [
    { id: 220, title: "작게" },
    { id: 300, title: "보통" },
    { id: 380, title: "크게" },
] as const;
export type MachineSize = (typeof SIZE_CHOICES)[number]["id"];

export interface Prefs {
    sound: boolean;
    voice: VoiceId;
    volume: VolumeId;
    haptics: boolean;
    /** 소리말(드르륵·툭 같은 글자)을 화면에 띄우는가 */
    words: boolean;
    notches: number;
    turns: number;
    size: MachineSize;
    /** 한 번 뽑는 데 드는 크레딧 */
    cost: number;
    /** 가챠를 하나 모을 때(물건을 하나 기록할 때) 받는 크레딧 */
    earn: number;
    /** 하루에 받을 수 있는 크레딧에 상한(10개)을 두는가. 끄면 한도 없이 받아 보는 시험용이다 */
    capOn: boolean;
    /** 로그인한 사람처럼 보기(모의) */
    signedIn: boolean;
}

export interface Run {
    at: number;
    /** 손으로 돌렸는가, 그냥 열었는가 */
    mode: "hand" | "skip";
    /** 손잡이를 잡은 뒤 캡슐이 나오기까지(ms). 그냥 열기는 0 */
    ms: number;
    notches: number;
    turns: number;
    size: number;
    sound: boolean;
    haptics: boolean;
    voice: VoiceId;
}

export interface Saved {
    prefs: Prefs;
    /** 모의 크레딧 */
    balance: number;
    /** 모은 가챠의 수(모의) — 누른 횟수다. 진짜 앱에서는 기록한 물건 수에서 온다 */
    gachas: number;
    /** 오늘 받은 크레딧(기기 날짜 기준, 모의). 하루 한도를 셈하는 데 쓴다 */
    earned: EarnedToday | null;
    /** 네모 도감: 카드 이름 → 개수 */
    owned: Owned;
    pulls: number;
    runs: Run[];
}

export const MAX_RUNS = 30;
/** 처음 잔액 — 한 번 뽑는 데 2개가 드니 두 번 뽑을 수 있다 */
export const START_BALANCE = 4;

export const DEFAULT_PREFS: Prefs = {
    sound: false,
    voice: DEFAULT_VOICE,
    volume: DEFAULT_VOLUME,
    haptics: true,
    words: true,
    notches: DEFAULT_TURN.notches,
    turns: DEFAULT_TURN.turns,
    size: 300,
    cost: DEFAULT_COST,
    earn: DEFAULT_EARN,
    capOn: true,
    signedIn: true,
};

export function defaultSaved(): Saved {
    return {
        prefs: { ...DEFAULT_PREFS },
        balance: START_BALANCE,
        gachas: 0,
        earned: null,
        owned: {},
        pulls: 0,
        runs: [],
    };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const pick = <T extends number | string>(value: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback;

const flag = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

export function parsePrefs(value: unknown): Prefs {
    const source = isRecord(value) ? value : {};
    return {
        sound: flag(source.sound, DEFAULT_PREFS.sound),
        voice: isVoiceId(source.voice) ? source.voice : DEFAULT_PREFS.voice,
        volume: isVolumeId(source.volume) ? source.volume : DEFAULT_PREFS.volume,
        haptics: flag(source.haptics, DEFAULT_PREFS.haptics),
        words: flag(source.words, DEFAULT_PREFS.words),
        notches: pick(source.notches, NOTCH_CHOICES, DEFAULT_PREFS.notches as (typeof NOTCH_CHOICES)[number]),
        turns: pick(source.turns, TURN_CHOICES, DEFAULT_PREFS.turns as (typeof TURN_CHOICES)[number]),
        size: pick(
            source.size,
            SIZE_CHOICES.map((choice) => choice.id),
            DEFAULT_PREFS.size,
        ),
        cost: pick(source.cost, COST_CHOICES, DEFAULT_PREFS.cost as (typeof COST_CHOICES)[number]),
        earn: pick(source.earn, EARN_CHOICES, DEFAULT_PREFS.earn as (typeof EARN_CHOICES)[number]),
        capOn: flag(source.capOn, DEFAULT_PREFS.capOn),
        signedIn: flag(source.signedIn, DEFAULT_PREFS.signedIn),
    };
}

function parseEarned(value: unknown): EarnedToday | null {
    if (!isRecord(value)) return null;
    const { day, amount } = value;
    if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 0 || amount > 99999) return null;
    return { day, amount };
}

function parseRun(value: unknown): Run | null {
    if (!isRecord(value)) return null;
    const { at, mode, ms, notches, turns, size, sound, haptics, voice } = value;
    if (typeof at !== "number" || !Number.isFinite(at)) return null;
    if (mode !== "hand" && mode !== "skip") return null;
    if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0 || ms > 600000) return null;
    if (typeof notches !== "number" || typeof turns !== "number" || typeof size !== "number") return null;
    if (typeof sound !== "boolean" || typeof haptics !== "boolean" || !isVoiceId(voice)) return null;
    return { at, mode, ms, notches, turns, size, sound, haptics, voice };
}

/** 저장소에서 읽은 글을 다듬는다. 깨졌거나 비어 있으면 처음 값으로 돌아간다 */
export function parseSaved(raw: string | null): Saved {
    if (!raw) return defaultSaved();
    let value: unknown;
    try {
        value = JSON.parse(raw);
    } catch {
        return defaultSaved();
    }
    if (!isRecord(value)) return defaultSaved();
    const count = (raw: unknown) =>
        typeof raw === "number" && Number.isInteger(raw) && raw >= 0 && raw <= 99999 ? raw : 0;
    return {
        prefs: parsePrefs(value.prefs),
        balance: parseBalance(value.balance, START_BALANCE),
        gachas: count(value.gachas),
        earned: parseEarned(value.earned),
        owned: parseOwned(value.owned, ITEM_IDS),
        pulls: count(value.pulls),
        runs: (Array.isArray(value.runs) ? value.runs : [])
            .map(parseRun)
            .filter((run): run is Run => run !== null)
            .slice(-MAX_RUNS),
    };
}

export function serializeSaved(saved: Saved): string {
    return JSON.stringify({ version: 1, ...saved });
}

/** 기록을 더한다. 오래된 것부터 `MAX_RUNS` 개까지만 남긴다 */
export function addRun(runs: readonly Run[], run: Run): Run[] {
    return [...runs, run].slice(-MAX_RUNS);
}

export interface RunSummary {
    hand: { count: number; avgMs: number | null; fastestMs: number | null; slowestMs: number | null };
    skip: { count: number };
}

export function summarizeRuns(runs: readonly Run[]): RunSummary {
    const hand = runs.filter((run) => run.mode === "hand").map((run) => run.ms);
    return {
        hand: {
            count: hand.length,
            avgMs: hand.length ? Math.round(hand.reduce((sum, ms) => sum + ms, 0) / hand.length) : null,
            fastestMs: hand.length ? Math.min(...hand) : null,
            slowestMs: hand.length ? Math.max(...hand) : null,
        },
        skip: { count: runs.filter((run) => run.mode === "skip").length },
    };
}
