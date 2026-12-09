import { describe, expect, it } from "vitest";

import {
    SCENES,
    STAGE,
    ZOOM_NAME_AT,
    centroid,
    detailAt,
    findScene,
    isInView,
    nameVisible,
    shopState,
    toStagePercent,
} from "./data";

describe("지도 핀 시험 자료 (#392)", () => {
    it("배치마다 가게가 여섯 곳이고, 모두 그림 칸 안에 있다", () => {
        for (const scene of SCENES) {
            expect(scene.shops).toHaveLength(6);
            for (const shop of scene.shops) {
                expect(shop.x).toBeGreaterThan(0);
                expect(shop.x).toBeLessThan(STAGE.width);
                expect(shop.y).toBeGreaterThan(0);
                expect(shop.y).toBeLessThan(STAGE.height);
            }
        }
    });

    it("가게 이름과 번호가 겹치지 않는다", () => {
        const { shops } = findScene("spread");
        expect(new Set(shops.map((shop) => shop.id)).size).toBe(shops.length);
        expect(new Set(shops.map((shop) => shop.name)).size).toBe(shops.length);
    });

    it("네 가지 상태가 모두 나온다", () => {
        const states = new Set(findScene("spread").shops.map(shopState));
        expect([...states].sort()).toEqual(["unvisited", "visited", "visited-wish", "wish"]);
    });

    it("붐빌 때는 가게들이 서로 가까이 모여 있다", () => {
        const spread = findScene("spread").shops;
        const crowded = findScene("crowded").shops;
        const reach = (shops: typeof spread) => {
            const xs = shops.map((shop) => shop.x);
            const ys = shops.map((shop) => shop.y);
            return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
        };
        expect(reach(crowded)).toBeLessThan(reach(spread) / 2);
    });
});

describe("확대와 자리 (#392)", () => {
    it("가운데 점은 어느 확대에서도 화면 가운데에 있다", () => {
        const focus = { x: 100, y: 200 };
        for (const zoom of [1, 2, 3]) {
            expect(toStagePercent(focus, focus, zoom)).toEqual({ left: 50, top: 50 });
        }
    });

    it("확대할수록 가운데에서 멀어진다", () => {
        const focus = { x: 180, y: 220 };
        const point = { x: 216, y: 220 };
        const near = toStagePercent(point, focus, 1).left - 50;
        const far = toStagePercent(point, focus, 3).left - 50;
        expect(far).toBeCloseTo(near * 3, 5);
        expect(near).toBeCloseTo((36 / STAGE.width) * 100, 5);
    });

    it("화면 안과 밖을 가른다", () => {
        expect(isInView({ left: 50, top: 50 })).toBe(true);
        expect(isInView({ left: 103, top: 50 })).toBe(true);
        expect(isInView({ left: 120, top: 50 })).toBe(false);
        expect(isInView({ left: 50, top: -10 })).toBe(false);
    });

    it("가운데는 가게들의 평균이고, 가게가 없으면 그림의 한가운데다", () => {
        expect(
            centroid([
                { x: 0, y: 0 },
                { x: 100, y: 200 },
            ]),
        ).toEqual({ x: 50, y: 100 });
        expect(centroid([])).toEqual({ x: STAGE.width / 2, y: STAGE.height / 2 });
    });
});

describe("이름 보이기 (#392)", () => {
    it("항상은 늘 보이고, 눌렀을 때만은 고른 곳만 보인다", () => {
        expect(nameVisible("always", 1, false)).toBe(true);
        expect(nameVisible("tap", 3, false)).toBe(false);
        expect(nameVisible("tap", 1, true)).toBe(true);
    });

    it("확대했을 때만은 정해진 단계부터 보인다", () => {
        expect(nameVisible("zoom", 1, false)).toBe(false);
        expect(nameVisible("zoom", ZOOM_NAME_AT, false)).toBe(true);
        expect(nameVisible("zoom", 3, false)).toBe(true);
    });

    it("점 → 얼굴은 확대 단계마다 모양이 다르다", () => {
        expect([1, 2, 3].map((zoom) => detailAt(zoom as 1 | 2 | 3))).toEqual(["dot", "face", "face-name"]);
    });
});
