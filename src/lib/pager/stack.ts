/*
 * 홈 '최근 등록'의 쌓인 카드(#484 시험 화면에서 고른 안, 앱에는 #526). 카드가 지금 어디에 어떤 모양으로 있는지만 계산하고,
 * 끌고 붙는 움직임은 `useStackPager` 가 한다.
 *
 * `d` 는 카드가 맨 위(보는 자리)에서 얼마나 떨어져 있는가다. 0이면 맨 위, 1이면 다음 카드 자리, -1이면 넘겨 보낸 카드 자리.
 * 가로로만 넘기므로 세로 스크롤은 화면이 가진다.
 */

export interface Box {
    width: number;
    height: number;
}

export interface Pose {
    /** 맨 위 자리에서 옮긴 거리(px) */
    x: number;
    y: number;
    scale: number;
    /** 기울기(도) */
    rotate: number;
    opacity: number;
    zIndex: number;
    visible: boolean;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** 보이지 않게 치워 둘 때의 자세 */
const HIDDEN: Pose = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 0, zIndex: 0, visible: false };

/** 카드가 놓이는 상자(무대)의 높이(px) */
export const STAGE_HEIGHT = 380;

/** 카드 한 장의 가장 큰 너비(px). 휴대폰에서는 닿지 않고, 태블릿·PC에서 카드가 옆으로 길어지는 것만 막는다 */
export const CARD_MAX_WIDTH = 440;

/** 넘긴 카드를 더 멀리 보내는 거리(px). 카드가 최대 9도 기울어, 높이 340px 카드의 아래쪽 모서리가 이만큼 되돌아 들어온다 */
const FLY_EXTRA = 30;

/** 카드 한 장의 크기 — 상자 너비의 80%(최대 `CARD_MAX_WIDTH`), 높이는 뒤 카드가 아래로 비칠 자리를 뺀다 */
export function cardSize({ width, height }: Box): Box {
    return { width: Math.min(Math.round(width * 0.8), CARD_MAX_WIDTH), height: height - 40 };
}

/** 카드 한 장을 넘기는 데 필요한 손가락 거리(px) — 카드 너비의 75%(휴대폰에서 상자 너비의 60%) */
export function pagePx(box: Box): number {
    return Math.round(cardSize(box).width * 0.75);
}

/**
 * 카드의 자세. 넘긴(또는 넘기는 중인) 카드는 옆으로 날아가며 기울고 흐려지고,
 * 뒤에 쌓인 카드는 아래로 조금씩 내려가고 작아지며, 맨 위 카드가 넘어갈수록 앞으로 올라온다.
 */
export function stackPose(d: number, box: Box): Pose {
    if (d < -1.2 || d > 3.5) return HIDDEN;
    if (d <= 0) {
        const away = clamp(-d, 0, 1.2);
        return {
            // 기울어진 카드의 모서리까지 상자 밖으로 나가도록 조금 더 보낸다(안 그러면 지나간 카드의 귀퉁이가 왼쪽 끝에 비친다)
            x: -away * (box.width * 0.95 + FLY_EXTRA),
            y: 0,
            scale: 1,
            rotate: -away * 9,
            opacity: clamp(1 - Math.max(0, away - 0.55) * 1.6, 0, 1),
            zIndex: 300,
            visible: true,
        };
    }
    const depth = Math.min(d, 3);
    return {
        x: 0,
        y: depth * 14,
        scale: 1 - depth * 0.05,
        rotate: Math.sin(d * 2.1) * 1.6,
        opacity: 1 - Math.max(0, d - 2) * 0.6,
        zIndex: 200 - Math.round(d * 10),
        visible: true,
    };
}

/**
 * 자세를 CSS 로 옮긴다. `stretch` 는 넘기는 방향(가로)으로 늘어나는 비율(쫀득함) — 가로로 늘리고 세로는 조금 줄인다.
 * 숫자는 소수 둘째 자리까지만 적어 문자열이 길어지지 않게 한다.
 */
export function poseToCss(
    pose: Pose,
    stretch: number,
): { transform: string; opacity: string; zIndex: string; visibility: "visible" | "hidden" } {
    const scaleX = pose.scale * (1 + stretch);
    const scaleY = pose.scale * (1 - stretch * 0.6);
    const f = (n: number) => Math.round(n * 100) / 100;
    return {
        transform: `translate3d(${f(pose.x)}px, ${f(pose.y)}px, 0) rotate(${f(pose.rotate)}deg) scale(${f(scaleX)}, ${f(scaleY)})`,
        opacity: String(f(pose.opacity)),
        zIndex: String(pose.zIndex),
        visibility: pose.visible ? "visible" : "hidden",
    };
}
