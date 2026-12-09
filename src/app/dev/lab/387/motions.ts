import type { ExpressionId } from "@/lib/nemo/expressions";
import type { PoseId } from "@/lib/nemo/poses";

/*
 * 저장하는 순간의 움직임 시험(#387)이 쓰는 값과 계산. 화면 없이 확인할 수 있는 것만 여기에 둔다.
 * 시간은 모두 ms다. 사람이 눈으로 보고 고르는 시험이라 '느리게 보기'(SLOW_FACTOR 배)로 늘려 볼 수 있다.
 */

export type MotionId = "none" | "stamp" | "stack" | "check" | "nod";
export type LeaveId = "slide" | "fade" | "cut";

export interface MotionInfo {
    id: MotionId;
    /** 화면에 보이는 이름 */
    title: string;
    summary: string;
    /** 네모가 내는 소리말(docs/decisions/0008-character.md). 캐릭터가 나오지 않으면 null */
    sound: string | null;
    /** 저장을 누른 뒤 움직임이 끝나기까지(ms). 0이면 지금처럼 움직임이 없다 */
    durationMs: number;
}

/** 초당 장수 — 부드럽게 잇지 않고 끊어 보여 준다(앱 안 카메라 시험 #333과 같은 결) */
export const NOD_FPS = 8;
export const FRAME_MS = 1000 / NOD_FPS;

export interface NodFrame {
    /** 캐릭터 원본(src/lib/nemo)에 있는 자세·표정만 쓴다(U8) */
    pose: PoseId;
    expression: ExpressionId;
    /** 아래로(+) 위로(-) 옮긴 칸(px) */
    dy: number;
    /** 기울기(deg) */
    rotate: number;
}

/** 아래에서 올라와, 웃고, 꾸벅하고, 눈을 찡긋하고, 으쓱한다 */
export const NOD_FRAMES: readonly NodFrame[] = [
    { pose: "stand", expression: "base", dy: 16, rotate: 0 },
    { pose: "stand", expression: "happy", dy: 0, rotate: 0 },
    { pose: "stand", expression: "happy", dy: 6, rotate: -7 },
    { pose: "stand", expression: "wink", dy: 0, rotate: 0 },
    { pose: "stand", expression: "happy", dy: -4, rotate: 3 },
];

export const MOTIONS: readonly MotionInfo[] = [
    {
        id: "none",
        title: "지금처럼",
        summary: "움직임 없이 바로 목록으로 넘어가요. 비교하려고 둔 칸이에요.",
        sound: null,
        durationMs: 0,
    },
    {
        id: "stamp",
        title: "도장 꾹",
        summary: "네모 도장이 위에서 내려와 카드를 꾹 누르고 자국이 남아요.",
        sound: "꾹!",
        durationMs: 640,
    },
    {
        id: "stack",
        title: "차곡",
        summary: "카드가 아래의 더미 위로 내려앉고 개수가 하나 늘어요. 캐릭터는 나오지 않아요.",
        sound: "차곡!",
        durationMs: 620,
    },
    {
        id: "check",
        title: "체크 슥",
        summary: "동그라미와 체크가 손으로 쓰이듯 그려져요. 가장 조용해요. 캐릭터는 나오지 않아요.",
        sound: null,
        durationMs: 480,
    },
    {
        id: "nod",
        title: "네모 끄덕",
        summary: "네모가 초당 8장으로 끊어서 올라오고 웃고 꾸벅해요.",
        sound: "달그락!",
        durationMs: Math.round(NOD_FRAMES.length * FRAME_MS),
    },
];

export interface LeaveInfo {
    id: LeaveId;
    title: string;
    summary: string;
    /** 넘어가는 데 걸리는 시간(ms) */
    durationMs: number;
}

export const LEAVES: readonly LeaveInfo[] = [
    { id: "slide", title: "옆으로 밀기", summary: "저장한 화면이 오른쪽으로 밀려 나가요.", durationMs: 240 },
    { id: "fade", title: "사라지기", summary: "저장한 화면이 옅어지며 목록이 보여요.", durationMs: 180 },
    { id: "cut", title: "바로 바꾸기", summary: "움직임 뒤에 바로 목록으로 바뀌어요.", durationMs: 0 },
];

/** 움직임이 끝난 뒤 잠깐 머무는 시간 — 바로 넘어가면 방금 본 것을 놓친다 */
export const HOLD_MS = 160;
/** 움직임 줄이기: 움직임 없이 '저장했어요' 표시만 이만큼 보이고 넘어간다 */
export const REDUCED_MARK_MS = 600;
/** 연속으로 빠르게 등록할 때(빠른 등록) 한 번의 움직임 길이 */
export const QUICK_MS = 250;
/** '느리게 보기'에서 시간에 곱하는 수 */
export const SLOW_FACTOR = 4;

export interface Plan {
    /** 저장을 누른 뒤 움직임이 도는 시간 */
    motionMs: number;
    /** 움직임이 끝난 뒤 머무는 시간 */
    holdMs: number;
    /** 이전 화면으로 넘어가는 시간 */
    leaveMs: number;
    /** 모두 더한 시간. 0이면 바로 넘어간다 */
    totalMs: number;
}

export const motionInfo = (id: MotionId): MotionInfo => MOTIONS.find((motion) => motion.id === id) ?? MOTIONS[0];
export const leaveInfo = (id: LeaveId): LeaveInfo => LEAVES.find((leave) => leave.id === id) ?? LEAVES[0];

/**
 * 저장을 누른 뒤 거치는 시간표.
 * - 움직임 줄이기: 움직임도 넘어가는 움직임도 없이 짧은 표시만 보이고 바뀐다
 * - 지금처럼: 아무것도 없이 바로 바뀐다
 */
export function planFor(motion: MotionId, leave: LeaveId, reduced: boolean): Plan {
    if (reduced) return { motionMs: 0, holdMs: REDUCED_MARK_MS, leaveMs: 0, totalMs: REDUCED_MARK_MS };
    const motionMs = motionInfo(motion).durationMs;
    if (motionMs === 0) return { motionMs: 0, holdMs: 0, leaveMs: 0, totalMs: 0 };
    const leaveMs = leaveInfo(leave).durationMs;
    return { motionMs, holdMs: HOLD_MS, leaveMs, totalMs: motionMs + HOLD_MS + leaveMs };
}

/** 연속으로 저장할 때 한 번의 움직임 길이. 움직임 줄이기와 지금처럼은 움직임이 없다 */
export function quickMsFor(motion: MotionId, reduced: boolean): number {
    if (reduced || motionInfo(motion).durationMs === 0) return 0;
    return QUICK_MS;
}

/** 사람이 눈으로 볼 수 있게 시간을 늘린다 */
export const scaled = (ms: number, slow: boolean): number => (slow ? ms * SLOW_FACTOR : ms);

/**
 * 연속 등록 칸에서 다음에 채울 칸. 칸이 모두 차면 처음으로 돌아가 비우고 다시 채운다.
 * `taps`는 지금까지 누른 횟수다.
 */
export function slotForTap(taps: number, slots: number): { slot: number; clearFirst: boolean } {
    const slot = taps % slots;
    return { slot, clearFirst: slot === 0 && taps > 0 };
}

/** 앞의 움직임이 끝나기 전에 다시 눌렀는가 — 눌러도 막히지 않는지 세는 값 */
export function pressedBeforeEnd(lastTapAt: number | null, now: number, quickMs: number): boolean {
    return lastTapAt !== null && quickMs > 0 && now - lastTapAt < quickMs;
}
