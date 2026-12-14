import { createMask, type Mask } from "@/lib/cutout/mask";

/*
 * 모델 없이도 나누기를 시험해 보는 견본 장면(#483). 사진 대신 도형 몇 개를 놓고, 그 도형이 차지한 곳을 마스크로 쓴다.
 * 좌표는 가로 4, 세로 3인 판 위의 값이다. 시험 화면이 쓰는 지어낸 그림일 뿐 사용자의 사진이 아니다(docs/experiments.md E4).
 */

export const SCENE_WIDTH = 4;
export const SCENE_HEIGHT = 3;

export type Shape =
    | { kind: "ellipse"; x: number; y: number; rx: number; ry: number; fill: string }
    | { kind: "rect"; x: number; y: number; w: number; h: number; fill: string };

export interface Scene {
    id: string;
    title: string;
    summary: string;
    /** 이 장면에서 기대하는 후보 수(나누기를 알맞게 켰을 때) */
    expected: number;
    shapes: Shape[];
}

const ellipse = (x: number, y: number, rx: number, ry: number, fill: string): Shape => ({ kind: "ellipse", x, y, rx, ry, fill });
const rect = (x: number, y: number, w: number, h: number, fill: string): Shape => ({ kind: "rect", x, y, w, h, fill });

export const SCENES: readonly Scene[] = [
    {
        id: "six",
        title: "여섯 개가 떨어져 있어요",
        summary: "한 시리즈 여섯 종을 나란히 놓고 찍은 사진. 서로 떨어져 있어서 그대로 여섯으로 나뉘어야 해요. 아주 작은 조각(먼지)도 하나 있어요.",
        expected: 6,
        shapes: [
            ellipse(0.8, 0.8, 0.4, 0.48, "#f4a3a3"),
            ellipse(2, 0.8, 0.4, 0.48, "#f7d58b"),
            ellipse(3.2, 0.8, 0.4, 0.48, "#9ed6b6"),
            ellipse(0.8, 2.1, 0.4, 0.48, "#9cc5ee"),
            ellipse(2, 2.1, 0.4, 0.48, "#c9a8e6"),
            ellipse(3.2, 2.1, 0.4, 0.48, "#f2b27a"),
            ellipse(3.85, 1.45, 0.05, 0.05, "#888"),
        ],
    },
    {
        id: "touch",
        title: "둘이 살짝 붙어 있어요",
        summary: "두 개가 맞닿아 목이 좁게 이어진 사진. '나누기 세기'를 올리면 둘로 갈라져야 해요.",
        expected: 2,
        shapes: [ellipse(1.45, 1.5, 0.8, 0.8, "#f4a3a3"), ellipse(3, 1.5, 0.8, 0.8, "#9cc5ee")],
    },
    {
        id: "overlap",
        title: "하나가 다른 것을 가려요",
        summary: "카드 위에 키링이 올라간 사진처럼 겹친 경우. 이 방법으로는 하나로 묶여요(한계를 눈으로 보려는 장면).",
        expected: 1,
        shapes: [rect(0.7, 0.6, 2.2, 1.8, "#f7d58b"), ellipse(2.5, 1.6, 0.7, 0.7, "#9ed6b6")],
    },
    {
        id: "one",
        title: "하나뿐이에요",
        summary: "물건이 하나일 때. 지금처럼 한 개로 등록되고 고르는 창은 필요 없어요.",
        expected: 1,
        shapes: [ellipse(2, 1.5, 0.9, 1, "#c9a8e6")],
    },
];

export const sceneById = (id: string): Scene => SCENES.find((each) => each.id === id) ?? SCENES[0];

const inside = (shape: Shape, x: number, y: number): boolean => {
    if (shape.kind === "ellipse") {
        const dx = (x - shape.x) / shape.rx;
        const dy = (y - shape.y) / shape.ry;
        return dx * dx + dy * dy <= 1;
    }
    return x >= shape.x && x <= shape.x + shape.w && y >= shape.y && y <= shape.y + shape.h;
};

/** 장면에서 도형이 차지한 곳을 마스크로 만든다. 모델이 내놓는 '물건일 가능성'을 흉내 낸 0/1 값이다 */
export function sceneMask(scene: Scene, width: number, height: number): Mask {
    const mask = createMask(width, height);
    for (let py = 0; py < height; py++) {
        const y = ((py + 0.5) / height) * SCENE_HEIGHT;
        for (let px = 0; px < width; px++) {
            const x = ((px + 0.5) / width) * SCENE_WIDTH;
            if (scene.shapes.some((shape) => inside(shape, x, y))) mask.data[py * width + px] = 1;
        }
    }
    return mask;
}

/** 장면을 캔버스에 그린다. 바탕은 종이색, 도형마다 먹선을 두른다 */
export function drawScene(context: CanvasRenderingContext2D, scene: Scene, width: number, height: number): void {
    context.fillStyle = "#ece6d8";
    context.fillRect(0, 0, width, height);
    const sx = width / SCENE_WIDTH;
    const sy = height / SCENE_HEIGHT;
    context.lineWidth = Math.max(2, width / 160);
    context.strokeStyle = "#222";
    for (const shape of scene.shapes) {
        context.fillStyle = shape.fill;
        context.beginPath();
        if (shape.kind === "ellipse") context.ellipse(shape.x * sx, shape.y * sy, shape.rx * sx, shape.ry * sy, 0, 0, Math.PI * 2);
        else context.rect(shape.x * sx, shape.y * sy, shape.w * sx, shape.h * sy);
        context.fill();
        context.stroke();
    }
}
