/*
 * 최근 등록을 넘겨 보는 시안들(#484). 시안마다 '카드가 지금 어디에 어떤 모양으로 있는가'를 계산하는 함수 하나와
 * 카드 한 장을 넘기는 데 필요한 거리만 정한다. 움직이는 일(끌기·스프링)은 `usePager` 가 모든 시안에 똑같이 한다.
 *
 * `d` 는 카드가 가운데(보는 자리)에서 얼마나 떨어져 있는가다. 0이면 가운데, 1이면 다음 카드 자리, -1이면 지나간 카드 자리.
 * 팀이 가져오는 시안은 이 목록에 한 가지를 더하면 같은 시험 화면에서 나란히 볼 수 있다.
 */

export type Axis = "x" | "y";

export interface Box {
    width: number;
    height: number;
}

export interface Pose {
    /** 가운데 자리에서 옮긴 거리(px) */
    x: number;
    y: number;
    scale: number;
    /** 기울기(도) */
    rotate: number;
    opacity: number;
    zIndex: number;
    visible: boolean;
}

export interface Variant {
    id: string;
    title: string;
    summary: string;
    /** 넘기는 방향. 손가락이 움직이는 축이기도 하다 */
    axis: Axis;
    /** 무대(카드가 놓이는 상자)의 높이(px) */
    stageHeight: number;
    /** 카드 한 장의 크기 */
    cardSize(box: Box): Box;
    /** 카드 한 장을 넘기는 데 필요한 손가락 거리(px) */
    pagePx(box: Box): number;
    pose(d: number, box: Box): Pose;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const near = (d: number) => Math.min(Math.abs(d), 1);

/** 보이지 않게 치워 둘 때의 자세 */
const HIDDEN: Pose = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 0, zIndex: 0, visible: false };

/** 1. 한 장씩 멈추며 넘기는 큰 카드 — 양옆의 카드가 조금 보인다 */
const strip: Variant = {
    id: "strip",
    title: "큰 카드 한 장씩",
    summary: "한 장이 크게 가운데에 서고 양옆이 살짝 보여요. 옆으로 넘기면 한 장씩 멈춰요.",
    axis: "x",
    stageHeight: 380,
    cardSize: ({ width, height }) => ({ width: Math.round(width * 0.74), height: height - 24 }),
    pagePx: ({ width }) => Math.round(width * 0.74) + 14,
    pose(d, box) {
        if (Math.abs(d) > 2.5) return HIDDEN;
        const step = Math.round(box.width * 0.74) + 14;
        return {
            x: d * step,
            y: 0,
            scale: 1 - 0.07 * near(d),
            rotate: clamp(d, -1, 1) * 1.2,
            opacity: 1 - 0.4 * near(d),
            zIndex: 100 - Math.round(Math.abs(d) * 10),
            visible: true,
        };
    },
};

/** 2. 쌓인 카드 — 맨 위 카드를 옆으로 밀어 넘기면 뒤의 카드가 올라온다 */
const stack: Variant = {
    id: "stack",
    title: "쌓인 카드 밀어 넘기기",
    summary: "카드가 쌓여 있고 뒤 카드가 조금 보여요. 맨 위 카드를 옆으로 밀면 넘어가요.",
    axis: "x",
    stageHeight: 380,
    cardSize: ({ width, height }) => ({ width: Math.round(width * 0.8), height: height - 40 }),
    pagePx: ({ width }) => Math.round(width * 0.6),
    pose(d, box) {
        if (d < -1.2 || d > 3.5) return HIDDEN;
        if (d <= 0) {
            // 이미 넘긴(또는 넘기는 중인) 카드 — 옆으로 날아가며 기울고 흐려진다
            const away = clamp(-d, 0, 1.2);
            return {
                x: -away * box.width * 0.95,
                y: 0,
                scale: 1,
                rotate: -away * 9,
                opacity: clamp(1 - Math.max(0, away - 0.55) * 1.6, 0, 1),
                zIndex: 300,
                visible: true,
            };
        }
        // 뒤에 쌓인 카드 — 아래로 조금씩 내려가고 작아진다. 맨 위 카드가 넘어갈수록 앞으로 올라온다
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
    },
};

/** 3. 한 장이 상자를 가득 채우고 위아래로 넘긴다 */
const vertical: Variant = {
    id: "vertical",
    title: "한 장 가득 위아래",
    summary: "한 장이 화면을 가득 채워요. 위로 밀면 다음, 아래로 밀면 이전 카드예요.",
    axis: "y",
    stageHeight: 440,
    cardSize: ({ width, height }) => ({ width, height }),
    pagePx: ({ height }) => height,
    pose(d, box) {
        if (Math.abs(d) > 1.6) return HIDDEN;
        return {
            x: 0,
            y: d * box.height,
            scale: 1 - 0.05 * near(d),
            rotate: 0,
            opacity: 1 - 0.5 * near(d),
            zIndex: 100 - Math.round(Math.abs(d) * 10),
            visible: true,
        };
    },
};

export const VARIANTS: readonly Variant[] = [strip, stack, vertical];

export const variantById = (id: string): Variant => VARIANTS.find((each) => each.id === id) ?? VARIANTS[0];

/**
 * 자세를 CSS 로 옮긴다. `stretch` 는 움직이는 방향으로 늘어나는 비율(쫀득함) — 그 방향으로 늘리고 반대 방향은 조금 줄인다.
 * 숫자는 소수 둘째 자리까지만 적어 문자열이 길어지지 않게 한다.
 */
export function poseToCss(
    pose: Pose,
    axis: Axis,
    stretch: number,
): { transform: string; opacity: string; zIndex: string; visibility: "visible" | "hidden" } {
    const along = pose.scale * (1 + stretch);
    const across = pose.scale * (1 - stretch * 0.6);
    const [sx, sy] = axis === "x" ? [along, across] : [across, along];
    const f = (n: number) => Math.round(n * 100) / 100;
    return {
        transform: `translate3d(${f(pose.x)}px, ${f(pose.y)}px, 0) rotate(${f(pose.rotate)}deg) scale(${f(sx)}, ${f(sy)})`,
        opacity: String(f(pose.opacity)),
        zIndex: String(pose.zIndex),
        visibility: pose.visible ? "visible" : "hidden",
    };
}
