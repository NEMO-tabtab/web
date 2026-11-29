import { createMask, feather, type Mask } from "./mask";

/*
 * 누끼 고치기(#263) — 손가락으로 물건 둘레를 따라 그린 모양을 마스크로. 모델이 필요 없다.
 * 실험(#215, PR #257)의 "손으로 따라 그리기"를 옮겼다.
 */

export interface Point {
    /** 0~1 */
    x: number;
    /** 0~1 */
    y: number;
}

/** 이보다 짧게 그린 선은 둘레로 보지 않는다(잘못 스친 것). 사진 긴 변에 대한 비율 */
const MIN_PERIMETER = 0.15;

/**
 * 손으로 그린 둘레(정규화 좌표의 꼭짓점들)를 채운 마스크. 선이 닫히지 않았으면 처음 점으로 이어 닫는다.
 * 화소 가운데를 지나는 가로줄마다 둘레와 만나는 곳을 찾아 짝수-홀수 규칙으로 칠한다.
 */
export function polygonMask(points: Point[], width: number, height: number): Mask {
    const mask = createMask(width, height);
    if (points.length < 3) return mask;
    const vertices = points.map((point) => ({ x: point.x * width, y: point.y * height }));

    for (let y = 0; y < height; y++) {
        const scan = y + 0.5;
        const crossings: number[] = [];
        for (let i = 0; i < vertices.length; i++) {
            const a = vertices[i];
            const b = vertices[(i + 1) % vertices.length];
            // 위 끝은 넣고 아래 끝은 빼서 꼭짓점을 두 번 세지 않는다
            if ((a.y <= scan && b.y > scan) || (b.y <= scan && a.y > scan)) {
                crossings.push(a.x + ((scan - a.y) / (b.y - a.y)) * (b.x - a.x));
            }
        }
        crossings.sort((a, b) => a - b);
        for (let i = 0; i + 1 < crossings.length; i += 2) {
            const from = Math.max(0, Math.ceil(crossings[i] - 0.5));
            const to = Math.min(width - 1, Math.floor(crossings[i + 1] - 0.5));
            for (let x = from; x <= to; x++) mask.data[y * width + x] = 1;
        }
    }
    return mask;
}

/** 그린 선의 길이(정규화 좌표, 닫는 선 포함) */
export function perimeter(points: Point[]): number {
    let length = 0;
    for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        length += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return points.length < 2 ? 0 : length;
}

/** 둘레로 쓸 만한 선인가 — 점이 셋 이상이고 너무 짧지 않다 */
export function isUsableLasso(points: Point[]): boolean {
    return points.length >= 3 && perimeter(points) >= MIN_PERIMETER;
}

/** 손으로 그린 둘레로 오린 마스크. 가장자리를 1px 흐려 계단을 부드럽게 한다 */
export function lassoMask(points: Point[], width: number, height: number): Mask {
    return feather(polygonMask(points, width, height), 1);
}
