import { EMPTY_SEEN, parseSeen, type SeenState } from "./steps";

/*
 * 시험 화면의 기록(#562). 사용자의 기록 저장소(`@/lib/db`)는 건드리지 않고(E4) 이 기기의 localStorage 한 칸에만 적는다.
 * 서버로 보내지 않는다. 화면의 '시험 기록 지우기'가 이 칸만 비운다.
 */

export const STORAGE_KEY = "nemo-lab:tutorial:v1";

export const HINT_STYLES = [
    { id: "bubble", title: "말풍선", detail: "가리키는 곳 바로 아래에 붙어요" },
    { id: "card", title: "아래 카드", detail: "화면 아래에 뜨고, 가리키는 곳에 테두리가 생겨요" },
] as const;
export type HintStyle = (typeof HINT_STYLES)[number]["id"];

export const DEFAULT_STYLE: HintStyle = "bubble";

export interface LabRecord {
    seen: SeenState;
    style: HintStyle;
}

export const EMPTY_RECORD: LabRecord = { seen: EMPTY_SEEN, style: DEFAULT_STYLE };

export function isHintStyle(value: unknown): value is HintStyle {
    return HINT_STYLES.some((style) => style.id === value);
}

/** 적어 둔 글을 읽는다. 읽지 못하면 처음 상태로 본다 */
export function parseRecord(text: string | null): LabRecord {
    if (!text) return EMPTY_RECORD;
    try {
        const raw = JSON.parse(text) as Record<string, unknown>;
        return {
            seen: parseSeen(raw?.seen),
            style: isHintStyle(raw?.style) ? raw.style : DEFAULT_STYLE,
        };
    } catch {
        return EMPTY_RECORD;
    }
}

export function readRecord(): LabRecord {
    if (typeof window === "undefined") return EMPTY_RECORD;
    try {
        return parseRecord(window.localStorage.getItem(STORAGE_KEY));
    } catch {
        return EMPTY_RECORD;
    }
}

export function writeRecord(record: LabRecord): void {
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch {
        // 사생활 보호 모드처럼 적을 수 없는 곳에서는 이 화면을 여는 동안만 기억한다
    }
}

export function clearRecord(): void {
    try {
        window.localStorage.removeItem(STORAGE_KEY);
    } catch {
        // 적을 수 없는 곳이면 지울 것도 없다
    }
}
