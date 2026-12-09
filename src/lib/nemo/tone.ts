import { COLORS } from "./geometry";
import type { Paint } from "./types";

/*
 * 그림을 칠하는 방식. 획(패스)은 그대로이고 색만 바꾼다 — 새로 그리지 않는다.
 * line 은 원본(흰 몸에 먹선)이고, ink 는 같은 그림을 먹 바탕에 흰 선으로 칠한다. 하단 메뉴의 등록 버튼처럼
 * 먹 채움이 필요한 자리에 쓴다.
 */

export type NemoTone = "line" | "ink";

/** ink 에서 먹과 종이를 서로 바꾼다. 볼터치와 옅은 면(cream)은 그대로 둔다 */
const INVERT: Partial<Record<Paint, Paint>> = { ink: "paper", paper: "ink" };

/** 이 획의 채움 색(이름). 채우지 않으면 undefined */
export function fillFor(fill: Paint | undefined, tone: NemoTone): Paint | undefined {
    if (!fill) return undefined;
    return tone === "ink" ? (INVERT[fill] ?? fill) : fill;
}

/** 선의 색 */
export function lineColorFor(tone: NemoTone): string {
    return tone === "ink" ? COLORS.paper : COLORS.ink;
}
