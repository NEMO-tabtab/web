/*
 * 그림의 투명한 부분을 읽어 물건의 윤곽을 따는 계산(#337).
 * 화면과 떼어 둔 순수 함수라 테스트로 확인한다(trace.test.ts).
 * 앱에서는 누끼 마스크도 같은 모양(칸마다 0 또는 1)이라 같은 방식으로 쓸 수 있을 것으로 본다(확인하지 못했다).
 */

export interface Point {
    x: number;
    y: number;
}

/** 다각형의 부호 있는 넓이(좌표계에 따라 부호가 달라진다) */
export function signedArea(points: readonly Point[]): number {
    let sum = 0;
    for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        sum += a.x * b.y - b.x * a.y;
    }
    return sum / 2;
}

/** 점이 다각형 안에 있는가 */
export function pointInPolygon(point: Point, polygon: readonly Point[]): boolean {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const a = polygon[i];
        const b = polygon[j];
        if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) {
            inside = !inside;
        }
    }
    return inside;
}

/** 칸 가장자리를 따라 모양의 바깥 테두리 한 바퀴를 찾는다. 모양이 여럿이면 가장 넓은 것 */
function boundaryLoop(mask: ArrayLike<number>, width: number, height: number): Point[] | null {
    const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && mask[y * width + x] !== 0;
    const stride = width + 1;
    const vertex = (x: number, y: number) => y * stride + x;

    // 안쪽 칸의 네 변 중 바깥과 맞닿은 변을, 모양을 오른쪽에 두고 도는 방향으로 모은다
    const outgoing = new Map<number, number[]>();
    const add = (ax: number, ay: number, bx: number, by: number) => {
        const from = vertex(ax, ay);
        const list = outgoing.get(from);
        if (list) list.push(vertex(bx, by));
        else outgoing.set(from, [vertex(bx, by)]);
    };
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (!inside(x, y)) continue;
            if (!inside(x, y - 1)) add(x, y, x + 1, y);
            if (!inside(x + 1, y)) add(x + 1, y, x + 1, y + 1);
            if (!inside(x, y + 1)) add(x + 1, y + 1, x, y + 1);
            if (!inside(x - 1, y)) add(x, y + 1, x, y);
        }
    }

    let best: Point[] | null = null;
    let bestArea = 0;
    for (const start of [...outgoing.keys()]) {
        const first = outgoing.get(start);
        if (!first || first.length === 0) continue;
        const loop: Point[] = [];
        let current = start;
        for (;;) {
            loop.push({ x: current % stride, y: Math.floor(current / stride) });
            const list = outgoing.get(current);
            const next = list?.pop();
            if (next === undefined) break;
            current = next;
            if (current === start) break;
        }
        const area = Math.abs(signedArea(loop));
        if (loop.length >= 4 && area > bestArea) {
            best = loop;
            bestArea = area;
        }
    }
    return best;
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared === 0) return Math.hypot(p.x - a.x, p.y - a.y);
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** 선을 단순하게 — 오차 `epsilon` 안에서 점을 줄인다(Douglas–Peucker) */
function simplifyOpen(points: readonly Point[], epsilon: number): Point[] {
    if (points.length < 3) return [...points];
    const first = points[0];
    const last = points[points.length - 1];
    let farthest = -1;
    let farthestDistance = 0;
    for (let i = 1; i < points.length - 1; i++) {
        const distance = distanceToSegment(points[i], first, last);
        if (distance > farthestDistance) {
            farthestDistance = distance;
            farthest = i;
        }
    }
    if (farthest === -1 || farthestDistance <= epsilon) return [first, last];
    const left = simplifyOpen(points.slice(0, farthest + 1), epsilon);
    const right = simplifyOpen(points.slice(farthest), epsilon);
    return [...left.slice(0, -1), ...right];
}

/** 닫힌 다각형을 단순하게 */
export function simplifyClosed(points: readonly Point[], epsilon: number): Point[] {
    if (points.length < 4) return [...points];
    let far = 1;
    let farDistance = -1;
    for (let i = 1; i < points.length; i++) {
        const distance = Math.hypot(points[i].x - points[0].x, points[i].y - points[0].y);
        if (distance > farDistance) {
            farDistance = distance;
            far = i;
        }
    }
    const a = simplifyOpen(points.slice(0, far + 1), epsilon);
    const b = simplifyOpen([...points.slice(far), points[0]], epsilon);
    return [...a.slice(0, -1), ...b.slice(0, -1)];
}

/** 모서리를 둥글게 깎는다(Chaikin). 계단 모양의 칸 테두리가 부드러운 곡선이 된다 */
export function smoothClosed(points: readonly Point[], rounds: number): Point[] {
    let current = [...points];
    for (let round = 0; round < rounds; round++) {
        const next: Point[] = [];
        for (let i = 0; i < current.length; i++) {
            const a = current[i];
            const b = current[(i + 1) % current.length];
            next.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y });
            next.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y });
        }
        current = next;
    }
    return current;
}

export interface TraceOptions {
    /** 점을 줄일 때 허용하는 오차(칸). 클수록 점이 적다 */
    epsilon?: number;
    /** 모서리를 깎는 횟수. 한 번마다 점이 두 배가 된다 */
    rounds?: number;
}

/**
 * 모양 칸(`mask` 가 0이 아닌 곳)의 바깥 윤곽을 0~1 범위의 점들로 돌려준다. 위쪽이 y가 큰 쪽이다.
 * 모양이 없으면 null.
 */
export function traceOutline(
    mask: ArrayLike<number>,
    width: number,
    height: number,
    options: TraceOptions = {},
): Point[] | null {
    const { epsilon = 2.2, rounds = 1 } = options;
    const loop = boundaryLoop(mask, width, height);
    if (!loop) return null;
    const simple = simplifyClosed(loop, epsilon);
    if (simple.length < 3) return null;
    const smooth = smoothClosed(simple, rounds);
    return smooth.map((p) => ({ x: p.x / width, y: 1 - p.y / height }));
}

/**
 * 윤곽 안쪽에 고리 구멍을 낼 자리를 찾는다. 위쪽에서부터 내려오며 구멍이 윤곽에서 `margin` 이상 떨어지는 첫 자리.
 * 없으면 null — 이때는 구멍 없이 만든다.
 */
export function findHoleCenter(outline: readonly Point[], radius: number, margin: number): Point | null {
    const topY = Math.max(...outline.map((p) => p.y));
    const bandX = outline.filter((p) => p.y > topY - 0.06).map((p) => p.x);
    const centerX = bandX.length > 0 ? bandX.reduce((sum, x) => sum + x, 0) / bandX.length : 0.5;
    const probeCount = 12;
    const fits = (center: Point) => {
        const reach = radius + margin;
        for (let i = 0; i < probeCount; i++) {
            const angle = (i / probeCount) * Math.PI * 2;
            const probe = { x: center.x + Math.cos(angle) * reach, y: center.y + Math.sin(angle) * reach };
            if (!pointInPolygon(probe, outline)) return false;
        }
        return pointInPolygon(center, outline);
    };
    for (let dy = radius + margin; dy < 0.4; dy += 0.01) {
        for (const dx of [0, -0.03, 0.03, -0.06, 0.06]) {
            const center = { x: centerX + dx, y: topY - dy };
            if (fits(center)) return center;
        }
    }
    return null;
}
