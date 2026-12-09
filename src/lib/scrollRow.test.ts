import { describe, expect, it } from "vitest";

import { revealDelta, scrollEdges, wheelScrollAmount } from "./scrollRow";

describe("scrollEdges — 줄의 어느 쪽에 더 있는가", () => {
    it("넘치지 않으면 양쪽 모두 없다", () => {
        expect(scrollEdges({ scrollLeft: 0, clientWidth: 400, scrollWidth: 400 })).toEqual({
            start: false,
            end: false,
        });
    });

    it("처음 자리에서는 오른쪽에만 더 있다", () => {
        expect(scrollEdges({ scrollLeft: 0, clientWidth: 300, scrollWidth: 900 })).toEqual({ start: false, end: true });
    });

    it("가운데에서는 양쪽에 더 있다", () => {
        expect(scrollEdges({ scrollLeft: 200, clientWidth: 300, scrollWidth: 900 })).toEqual({
            start: true,
            end: true,
        });
    });

    it("끝에서는 왼쪽에만 더 있다", () => {
        expect(scrollEdges({ scrollLeft: 600, clientWidth: 300, scrollWidth: 900 })).toEqual({
            start: true,
            end: false,
        });
    });

    it("화면 배율 때문에 생긴 1px 안쪽의 소수 차이는 끝으로 본다", () => {
        expect(scrollEdges({ scrollLeft: 599.4, clientWidth: 300, scrollWidth: 900 })).toEqual({
            start: true,
            end: false,
        });
        expect(scrollEdges({ scrollLeft: 0.6, clientWidth: 300, scrollWidth: 900 })).toEqual({
            start: false,
            end: true,
        });
    });
});

describe("revealDelta — 고른 칸을 보이게 하려면 얼마나 움직이는가", () => {
    const view = { viewLeft: 0, viewRight: 400, margin: 40 };

    it("이미 안쪽에 있으면 움직이지 않는다", () => {
        expect(revealDelta({ ...view, itemLeft: 100, itemRight: 180 })).toBe(0);
    });

    it("오른쪽 밖에 있으면 오른쪽 끝에서 여백만큼 떨어지게 오른쪽으로 민다", () => {
        expect(revealDelta({ ...view, itemLeft: 500, itemRight: 580 })).toBe(220);
    });

    it("오른쪽 끝에 걸쳐 있어도 여백 안이면 민다", () => {
        expect(revealDelta({ ...view, itemLeft: 300, itemRight: 380 })).toBe(20);
    });

    it("왼쪽 밖에 있으면 왼쪽으로(음수) 민다", () => {
        expect(revealDelta({ ...view, itemLeft: -120, itemRight: -40 })).toBe(-160);
    });

    it("줄보다 넓은 칸은 왼쪽 끝을 맞춘다", () => {
        expect(revealDelta({ ...view, itemLeft: 90, itemRight: 600 })).toBe(50);
    });
});

describe("wheelScrollAmount — 휠을 옆 이동으로 바꾸기", () => {
    const base = {
        deltaX: 0,
        deltaY: 100,
        deltaMode: 0,
        ctrlKey: false,
        scrollLeft: 100,
        clientWidth: 300,
        scrollWidth: 900,
    };

    it("위아래로 굴린 만큼 옆으로 움직인다", () => {
        expect(wheelScrollAmount(base)).toBe(100);
        expect(wheelScrollAmount({ ...base, deltaY: -60 })).toBe(-60);
    });

    it("줄 단위 휠은 픽셀로 바꾼다", () => {
        expect(wheelScrollAmount({ ...base, deltaY: 3, deltaMode: 1 })).toBe(48);
    });

    it("옆으로 미는 휠이면 브라우저에 맡긴다", () => {
        expect(wheelScrollAmount({ ...base, deltaX: 80, deltaY: 20 })).toBeNull();
        expect(wheelScrollAmount({ ...base, deltaX: 100, deltaY: 100 })).toBeNull();
    });

    it("Ctrl+휠(확대)은 건드리지 않는다", () => {
        expect(wheelScrollAmount({ ...base, ctrlKey: true })).toBeNull();
    });

    it("넘치지 않는 줄은 건드리지 않아 화면이 그대로 넘어간다", () => {
        expect(wheelScrollAmount({ ...base, scrollLeft: 0, scrollWidth: 300 })).toBeNull();
    });

    it("굴리는 쪽 끝에 닿았으면 건드리지 않아 화면이 막히지 않는다", () => {
        expect(wheelScrollAmount({ ...base, scrollLeft: 600 })).toBeNull();
        expect(wheelScrollAmount({ ...base, scrollLeft: 0, deltaY: -50 })).toBeNull();
    });

    it("반대쪽으로는 끝에서도 움직인다", () => {
        expect(wheelScrollAmount({ ...base, scrollLeft: 600, deltaY: -50 })).toBe(-50);
        expect(wheelScrollAmount({ ...base, scrollLeft: 0, deltaY: 50 })).toBe(50);
    });
});
