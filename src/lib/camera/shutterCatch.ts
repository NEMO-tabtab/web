import type { ExpressionId } from "@/lib/nemo/expressions";
import type { PoseId } from "@/lib/nemo/poses";

/*
 * 찍은 순간의 움직임(#333) — 셔터를 누르면 카메라 화면 위에서 네모가 찍힌 사진을 두 손으로 받아 든다.
 * 부드럽게 잇지 않고 몇 장만 끊어 보여 주는 저프레임(stop-motion)이다. 장면마다 그림이 바뀌므로
 * CSS 의 keyframes 가 아니라 장면 목록을 차례로 보여 준다. 길이·장수는 여기 한 곳에서 정한다.
 */

/** 초당 장면 수. 10 을 넘으면 매끈해져서 끊어 보이는 맛이 사라진다 */
export const CATCH_FPS = 8;
/** 한 장면이 머무는 시간(ms) */
export const CATCH_FRAME_MS = Math.round(1000 / CATCH_FPS);

/** 방금 찍은 사진 카드(하얀 테두리를 두른 인화지) — 카메라 화면에 대한 비율로 둔다 */
export interface CatchCard {
    /** 카드의 너비. 화면 너비의 비율(1 = 가득) */
    scale: number;
    /** 카드 가운데의 세로 위치. 화면 높이의 비율(0 = 맨 위, 1 = 맨 아래) */
    y: number;
    /** 기울기(도) */
    rotate: number;
}

/** 아래에서 올라오는 네모 */
export interface CatchNemo {
    pose: PoseId;
    expression: ExpressionId;
    /** 올라온 정도. 0 = 화면 밖으로 다 내려감, 1 = 발이 화면 아래에 닿음, 1 넘으면 위로 뜸 */
    rise: number;
    /** 몸 전체의 기울기(도). 발밑이 축이다 */
    tilt: number;
}

export interface CatchFrame {
    /** 화면이 하얗게 번쩍인다 */
    flash?: boolean;
    card?: CatchCard;
    nemo?: CatchNemo;
    /** 이 장면만 머무는 시간(ms). 없으면 CATCH_FRAME_MS */
    ms?: number;
}

/**
 * 장면 여섯 장(약 0.75초):
 * 번쩍 → 찍힌 사진이 크게 → 사진이 작아지며 네모가 올라옴(팔을 뻗음) → 두 손으로 붙잡고 찡긋 → 으쓱 → 내려감
 */
export const CATCH_FRAMES: readonly CatchFrame[] = [
    { flash: true },
    { card: { scale: 0.8, y: 0.46, rotate: -2 } },
    {
        card: { scale: 0.46, y: 0.6, rotate: 4 },
        nemo: { pose: "cheer", expression: "surprised", rise: 0.5, tilt: 0 },
    },
    { nemo: { pose: "catch", expression: "wink", rise: 1, tilt: -2 } },
    { nemo: { pose: "catch", expression: "proud", rise: 1.07, tilt: 2 } },
    { nemo: { pose: "catch", expression: "happy", rise: 0.45, tilt: 0 } },
];

/**
 * 움직임을 줄인 기기 설정(모션 줄이기)에서는 끊어 보여 주지 않고,
 * 사진을 든 네모를 멈춘 그림으로 잠깐만 보여 준다. 찍혔다는 알림은 그대로 전한다.
 */
export const CALM_FRAMES: readonly CatchFrame[] = [
    { nemo: { pose: "catch", expression: "wink", rise: 1, tilt: 0 }, ms: 700 },
];

export const catchFrames = (calm: boolean): readonly CatchFrame[] => (calm ? CALM_FRAMES : CATCH_FRAMES);

/** 한 번의 움직임이 끝나기까지(ms) */
export const catchDuration = (frames: readonly CatchFrame[]): number =>
    frames.reduce((sum, frame) => sum + (frame.ms ?? CATCH_FRAME_MS), 0);
