import {
    CAP_CHOICES,
    DEFAULT_CAP,
    DEFAULT_DURATION,
    DEFAULT_TAPS_PER_CREDIT,
    DURATION_CHOICES,
    TAPS_PER_CREDIT_CHOICES,
    type CreditCap,
    type DurationS,
    type TapsPerCredit,
} from "./waitBox";

/*
 * 시험 화면의 설정과 기록(#563). 사용자의 기록 저장소(`@/lib/db`)는 건드리지 않고(E4),
 * 이 기기의 localStorage 한 칸에만 적는다. 서버로 보내지 않는다. 화면의 '시험 기록 지우기'가 이 칸을 비운다.
 * 크레딧 잔액은 모의다 — 진짜 크레딧(서버가 가진다, 결정 기록 0006)과 아무 관계가 없다.
 */

export const STORAGE_KEY = "nemo-lab:wait-box:v1";

/** 남겨 두는 시험 기록의 수 */
export const RUN_LIMIT = 8;

export interface Prefs {
    durationS: DurationS;
    tapsPerCredit: TapsPerCredit;
    cap: CreditCap;
    /** 중간에 한 번 멈췄다 이어 받기 */
    stall: boolean;
    /** 로그인한 사람처럼 보기(모의) */
    signedIn: boolean;
    /** 계정마다 처음 한 번만 주기 */
    onceOnly: boolean;
    haptics: boolean;
}

export const DEFAULT_PREFS: Prefs = {
    durationS: DEFAULT_DURATION,
    tapsPerCredit: DEFAULT_TAPS_PER_CREDIT,
    cap: DEFAULT_CAP,
    stall: false,
    signedIn: true,
    // 시험하는 사람이 여러 번 받아 볼 수 있게 끈 채로 둔다. 서버에 제안하는 규칙은 '처음 한 번만'이다
    onceOnly: false,
    haptics: true,
};

/** 한 번 받기를 마친 기록 — 결과를 이슈에 옮겨 적기 좋게 남긴다 */
export interface Run {
    at: number;
    durationS: number;
    stall: boolean;
    taps: number;
    credits: number;
    tapsPerCredit: number;
    cap: number;
    signedIn: boolean;
}

export interface LabState {
    prefs: Prefs;
    /** 모의 잔액 */
    balance: number;
    /** 상자 크레딧을 받은 적이 있는가(모의 계정) */
    rewarded: boolean;
    runs: Run[];
}

export const EMPTY_STATE: LabState = { prefs: DEFAULT_PREFS, balance: 0, rewarded: false, runs: [] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

function pick<T extends number>(choices: readonly T[], value: unknown, fallback: T): T {
    return choices.includes(value as T) ? (value as T) : fallback;
}

const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

const count = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;

function parsePrefs(value: unknown): Prefs {
    if (!isRecord(value)) return DEFAULT_PREFS;
    return {
        durationS: pick(DURATION_CHOICES, value.durationS, DEFAULT_PREFS.durationS),
        tapsPerCredit: pick(TAPS_PER_CREDIT_CHOICES, value.tapsPerCredit, DEFAULT_PREFS.tapsPerCredit),
        cap: pick(CAP_CHOICES, value.cap, DEFAULT_PREFS.cap),
        stall: bool(value.stall, DEFAULT_PREFS.stall),
        signedIn: bool(value.signedIn, DEFAULT_PREFS.signedIn),
        onceOnly: bool(value.onceOnly, DEFAULT_PREFS.onceOnly),
        haptics: bool(value.haptics, DEFAULT_PREFS.haptics),
    };
}

function parseRun(value: unknown): Run | null {
    if (!isRecord(value)) return null;
    const at = count(value.at);
    const durationS = count(value.durationS);
    const taps = count(value.taps);
    const credits = count(value.credits);
    const tapsPerCredit = count(value.tapsPerCredit);
    const cap = count(value.cap);
    if (at === null || durationS === null || taps === null || credits === null) return null;
    if (tapsPerCredit === null || cap === null) return null;
    return {
        at,
        durationS,
        stall: bool(value.stall, false),
        taps,
        credits,
        tapsPerCredit,
        cap,
        signedIn: bool(value.signedIn, false),
    };
}

/** 적어 둔 값을 읽는다. 없거나 깨졌으면 처음 값으로 돌아간다 */
export function parseState(raw: string | null): LabState {
    if (!raw) return EMPTY_STATE;
    let value: unknown;
    try {
        value = JSON.parse(raw);
    } catch {
        return EMPTY_STATE;
    }
    if (!isRecord(value)) return EMPTY_STATE;
    const runs = Array.isArray(value.runs)
        ? value.runs
              .map(parseRun)
              .filter((run): run is Run => run !== null)
              .slice(0, RUN_LIMIT)
        : [];
    return {
        prefs: parsePrefs(value.prefs),
        balance: count(value.balance) ?? 0,
        rewarded: bool(value.rewarded, false),
        runs,
    };
}

/** 받기를 마치면: 모의 잔액에 더하고, 받았다고 적고, 기록을 맨 앞에 넣는다 */
export function finishRun(state: LabState, run: Run): LabState {
    return {
        ...state,
        balance: state.balance + run.credits,
        rewarded: state.rewarded || run.credits > 0,
        runs: [run, ...state.runs].slice(0, RUN_LIMIT),
    };
}

export function readState(): LabState {
    try {
        return parseState(window.localStorage.getItem(STORAGE_KEY));
    } catch {
        return EMPTY_STATE;
    }
}

export function writeState(state: LabState): void {
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        // 저장할 수 없는 기기(사생활 보호 모드 등)에서는 이 화면을 여는 동안만 기억한다
    }
}

export function clearState(): void {
    try {
        window.localStorage.removeItem(STORAGE_KEY);
    } catch {
        // 지울 수 없으면 그대로 둔다
    }
}
