/*
 * 옆으로 넘기는 줄(`ScrollRow`, #385)의 계산. 화면과 떼어 둔 순수 함수라 테스트로 확인한다.
 * 브라우저 값(scrollLeft·getBoundingClientRect 등)을 읽어 숫자로 넘기면 얼마나 움직일지만 돌려준다.
 */

/** 이 값 이하의 차이는 같은 위치로 본다 — 화면 배율 때문에 scrollLeft 가 소수로 나오기도 한다 */
const EDGE_TOLERANCE = 1;

export interface ScrollMetrics {
    scrollLeft: number;
    clientWidth: number;
    scrollWidth: number;
}

/** 줄의 양쪽에 아직 보이지 않는 칸이 이어지는가 */
export function scrollEdges({ scrollLeft, clientWidth, scrollWidth }: ScrollMetrics): { start: boolean; end: boolean } {
    return {
        start: scrollLeft > EDGE_TOLERANCE,
        end: scrollLeft + clientWidth < scrollWidth - EDGE_TOLERANCE,
    };
}

export interface RevealBox {
    /** 줄이 보이는 구간(화면 좌표) */
    viewLeft: number;
    viewRight: number;
    /** 보이게 하고 싶은 칸(화면 좌표) */
    itemLeft: number;
    itemRight: number;
    /** 칸이 줄 끝에서 떨어져 있어야 할 거리 — 흐린 끝과 화살표 단추에 가리지 않게 */
    margin: number;
}

/**
 * 고른 칸이 줄 안에 온전히 보이려면 얼마나 옆으로 움직여야 하는가(오른쪽이 +).
 * 이미 보이면 0. 칸이 줄보다 넓으면 왼쪽 끝을 맞춘다.
 */
export function revealDelta({ viewLeft, viewRight, itemLeft, itemRight, margin }: RevealBox): number {
    const room = viewRight - viewLeft - margin * 2;
    if (itemRight - itemLeft >= room) return itemLeft - (viewLeft + margin);
    if (itemLeft < viewLeft + margin) return itemLeft - (viewLeft + margin);
    if (itemRight > viewRight - margin) return itemRight - (viewRight - margin);
    return 0;
}

export interface WheelInput extends ScrollMetrics {
    deltaX: number;
    deltaY: number;
    /** WheelEvent.deltaMode — 0 픽셀, 1 줄, 2 쪽 */
    deltaMode: number;
    ctrlKey: boolean;
}

/** 줄 수 단위로 온 휠을 픽셀로 바꿀 때 한 줄의 높이 */
const LINE_PIXELS = 16;

/**
 * 줄 위에서 마우스 휠을 위아래로 굴렸을 때 줄을 옆으로 얼마나 움직일지.
 * 브라우저에 맡겨야 하면 null — 이때는 화면이 그대로 위아래로 넘어간다.
 * - 이미 옆으로 미는 휠(트랙패드의 가로 스와이프, Shift+휠)과 확대(Ctrl+휠)는 건드리지 않는다.
 * - 줄이 넘치지 않거나, 굴리는 쪽 끝에 이미 닿았으면 건드리지 않는다. 끝에서 화면이 막히는 일이 없게.
 */
export function wheelScrollAmount(input: WheelInput): number | null {
    const { deltaX, deltaY, deltaMode, ctrlKey, scrollLeft, clientWidth, scrollWidth } = input;
    if (ctrlKey || deltaY === 0) return null;
    if (Math.abs(deltaX) >= Math.abs(deltaY)) return null;

    const reach = scrollWidth - clientWidth;
    if (reach <= EDGE_TOLERANCE) return null;

    const unit = deltaMode === 1 ? LINE_PIXELS : deltaMode === 2 ? clientWidth : 1;
    const amount = deltaY * unit;
    if (amount < 0 && scrollLeft <= EDGE_TOLERANCE) return null;
    if (amount > 0 && scrollLeft >= reach - EDGE_TOLERANCE) return null;
    return amount;
}
