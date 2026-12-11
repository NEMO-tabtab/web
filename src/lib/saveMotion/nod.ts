import type { ExpressionId } from "@/lib/nemo/expressions";
import type { PoseId } from "@/lib/nemo/poses";

/*
 * 저장하는 순간의 "네모 끄덕"(#387). 네모가 아래에서 올라와 웃고 꾸벅한다.
 * 시험 화면에서 아홉 가지를 견주고 이것으로 정했다(2026-12-11 사용자). 시험 화면(/dev/lab/387)도 같은 값을 쓴다.
 */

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

/** 함께 나오는 소리말(docs/decisions/0008-character.md) */
export const NOD_SOUND = "달그락!";
/** 움직임이 도는 시간 */
export const NOD_MS = Math.round(NOD_FRAMES.length * FRAME_MS);
/** 움직임이 끝난 뒤 잠깐 머무는 시간 — 바로 넘어가면 방금 본 것을 놓친다 */
export const HOLD_MS = 160;
/** 움직임 줄이기: 움직임 없이 '저장했어요' 표시만 이만큼 보이고 넘어간다 */
export const REDUCED_MARK_MS = 600;

/** 저장한 뒤 다음 화면으로 넘어가기까지 걸리는 시간 */
export function saveMotionMs(reduced: boolean): number {
    return reduced ? REDUCED_MARK_MS : NOD_MS + HOLD_MS;
}

/** 시작한 지 `elapsed` ms 일 때 보일 장면. 끝나면 마지막 장면에 머문다 */
export function nodFrameAt(elapsed: number): NodFrame {
    const index = Math.max(0, Math.floor(elapsed / FRAME_MS));
    return NOD_FRAMES[Math.min(NOD_FRAMES.length - 1, index)];
}
