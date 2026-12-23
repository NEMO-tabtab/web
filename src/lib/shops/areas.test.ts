import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { OTHER_AREA_ID, SHOP_AREAS, groupShopsByArea, shopAreaId } from "./areas";
import { shopListSchema } from "./schema";

const at = (id: string, lat: number, lng: number) => ({ id, lat, lng });

describe("가게가 속한 도시", () => {
    it("번호 앞부분으로 정한다 — 한국은 시도, 일본은 도도부현", () => {
        expect(shopAreaId(at("kr-11-440-001", 37.55, 126.92))).toBe("seoul");
        expect(shopAreaId(at("kr-26-230-001", 35.15, 129.06))).toBe("busan");
        expect(shopAreaId(at("kr-27-110-001", 35.87, 128.6))).toBe("daegu");
        expect(shopAreaId(at("kr-48-123-001", 35.22, 128.68))).toBe("changwon");
        expect(shopAreaId(at("jp-13-116-001", 35.73, 139.72))).toBe("tokyo");
        expect(shopAreaId(at("jp-27-127-001", 34.7, 135.5))).toBe("osaka");
        expect(shopAreaId(at("jp-40-132-001", 33.59, 130.42))).toBe("fukuoka");
    });

    it("번호로 정하면 좌표는 보지 않는다 — 좌표가 서울 한가운데여도 인천 번호면 '그 밖'", () => {
        expect(shopAreaId(at("kr-28-110-001", 37.5665, 126.978))).toBe(OTHER_AREA_ID);
        // 창원이 아닌 경상남도(김해 48250)
        expect(shopAreaId(at("kr-48-250-001", 35.23, 128.88))).toBe(OTHER_AREA_ID);
    });

    it("번호 규칙이 없는 가게는 가장 가까운 도시에, 50km 넘게 떨어지면 '그 밖'에 넣는다", () => {
        expect(shopAreaId(at("nemo-virtual", 37.5665, 126.978))).toBe("seoul");
        expect(shopAreaId(at("somewhere", 35.69, 139.7))).toBe("tokyo");
        // 제주
        expect(shopAreaId(at("somewhere", 33.5, 126.53))).toBe(OTHER_AREA_ID);
    });
});

describe("도시별로 묶기", () => {
    it("가게가 있는 도시만 정해진 순서로, 도시 안은 받은 순서대로, '그 밖'은 맨 뒤에 둔다", () => {
        const shops = [
            at("jp-13-116-001", 35.73, 139.72),
            at("kr-28-110-001", 37.45, 126.7),
            at("kr-11-440-002", 37.55, 126.92),
            at("nemo-virtual", 37.5665, 126.978),
            at("kr-11-140-001", 37.56, 126.98),
        ];
        const groups = groupShopsByArea(shops);
        expect(
            groups.map((group) => [group.id, group.name, group.country, group.shops.map((shop) => shop.id)]),
        ).toEqual([
            ["seoul", "서울", "kr", ["kr-11-440-002", "nemo-virtual", "kr-11-140-001"]],
            ["tokyo", "도쿄", "jp", ["jp-13-116-001"]],
            [OTHER_AREA_ID, "그 밖", undefined, ["kr-28-110-001"]],
        ]);
    });

    it("가게가 없으면 빈 목록이다", () => {
        expect(groupShopsByArea([])).toEqual([]);
    });
});

describe("저장소의 가게 목록 (public/shops/index.json)", () => {
    const { shops } = shopListSchema.parse(
        JSON.parse(readFileSync(path.join(process.cwd(), "public/shops/index.json"), "utf8")),
    );

    it("모든 가게가 어느 도시엔가 들어간다", () => {
        expect(shops.filter((shop) => shopAreaId(shop) === OTHER_AREA_ID).map((shop) => shop.id)).toEqual([]);
    });

    it("좌표가 번호의 도시에서 50km 안이다 — 좌표를 잘못 찾으면(다른 도시의 같은 이름) 여기서 걸린다", () => {
        const far = shops.flatMap((shop) => {
            const area = SHOP_AREAS.find((each) => each.id === shopAreaId(shop));
            if (!area) return [];
            const km = Math.hypot(
                (shop.lat - area.center.lat) * 111,
                (shop.lng - area.center.lng) * 111 * Math.cos((shop.lat * Math.PI) / 180),
            );
            return km > 50 ? [`${shop.id} ${area.name}에서 ${Math.round(km)}km`] : [];
        });
        expect(far).toEqual([]);
    });
});
