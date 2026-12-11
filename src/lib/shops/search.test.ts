import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import type { SlotInfo } from "./contents";
import { seriesListSchema, titleListSchema, type Series, type Title } from "./schema";
import { matchRank, searchShop, type FloorSlots } from "./search";

const titles: Title[] = [{ id: "chiikawa", name: "치이카와", aliases: ["ちいかわ", "먼작귀", "Chiikawa"] }];

const series: Series[] = [
    { id: "mascot", name: "먹보 마스코트", titleId: "chiikawa", releasedAt: "2026-03" },
    { id: "keyring", name: "치이카와 키링", releasedAt: "2026-09" },
    { id: "cats", name: "졸린 고양이", lineup: [{ id: "hachi", name: "하치와레 고양이" }] },
    { id: "trams", name: "꼬마 전차" },
];

const slot = (number: number, ...ids: string[]): SlotInfo => ({
    slot: { id: `s${number}`, x: 0, y: 0, w: 1, d: 2, h: 8, facing: "s", tiers: ids.length },
    number,
    tiers: ids.map((id, tier) => ({
        tier,
        series: series.find((each) => each.id === id) ?? null,
        lastVerifiedAt: null,
    })),
    seriesNames: [],
    priceText: null,
});

const floors: FloorSlots[] = [
    { floorId: "f1", floorLabel: "1층", slots: [slot(1, "trams", "cats"), slot(2, "mascot", "mascot")] },
    { floorId: "f2", floorLabel: "2층", slots: [slot(1, "trams")] },
];

describe("matchRank(#469)", () => {
    const title = titles[0];

    it("작품 이름과 별명, 원어로 찾는다", () => {
        for (const query of ["치이카와", "먼작귀", "chiikawa", "ちいかわ", "치이 카와"]) {
            expect(matchRank(series[0], title, query), query).toBe(0);
        }
    });

    it("시리즈 이름의 일부로 찾는다", () => {
        expect(matchRank(series[1], undefined, "키링")).toBe(0);
    });

    it("종류 이름으로 찾으면 덜 가까운 것으로 친다", () => {
        expect(matchRank(series[2], undefined, "하치와레")).toBe(1);
    });

    it("맞지 않거나 검색어가 비면 null", () => {
        expect(matchRank(series[3], undefined, "치이카와")).toBeNull();
        expect(matchRank(series[0], title, "   ")).toBeNull();
    });
});

describe("searchShop(#469)", () => {
    it("검색어가 비면 null — 평소 화면을 보인다", () => {
        expect(searchShop("  ", floors, series, titles)).toBeNull();
    });

    it("이 가게에서 맞는 가챠가 든 기기를 층과 번호와 함께 돌려준다", () => {
        const result = searchShop("치이카와", floors, series, titles)!;
        expect(result.machines.map((hit) => [hit.floorId, hit.info.number])).toEqual([["f1", 2]]);
        // 같은 기기에 같은 시리즈가 두 단에 있어도 한 번만
        expect(result.machines[0].matched.map((each) => each.id)).toEqual(["mascot"]);
    });

    it("가게 기기에 없는 관련 가챠는 따로 담는다", () => {
        const result = searchShop("치이카와", floors, series, titles)!;
        expect(result.elsewhere.map((each) => each.id)).toEqual(["keyring"]);
    });

    it("관련 가챠는 이름이 맞는 것이 종류만 맞는 것보다 먼저다", () => {
        const extra: Series[] = [
            ...series,
            { id: "variant-only", name: "봉제 인형", lineup: [{ id: "c", name: "치이카와 인형" }] },
        ];
        const result = searchShop("치이카와", [], extra, titles)!;
        expect(result.elsewhere.map((each) => each.id)).toEqual(["keyring", "mascot", "variant-only"]);
    });

    it("맞는 것이 없으면 둘 다 비어 있다", () => {
        expect(searchShop("없는이름", floors, series, titles)).toEqual({ machines: [], elsewhere: [] });
    });

    it("저장소의 실제 가챠 목록에서 치이카와를 찾는다", () => {
        const read = (name: string) => JSON.parse(readFileSync(path.join(process.cwd(), "public/shops", name), "utf8"));
        const catalog = seriesListSchema.parse(read("series.json")).series;
        const all = titleListSchema.parse(read("titles.json")).titles;
        const byName = searchShop("치이카와", [], catalog, all)!;
        const byAlias = searchShop("먼작귀", [], catalog, all)!;
        expect(byName.elsewhere.length).toBeGreaterThan(0);
        expect(byAlias.elsewhere.length).toBeGreaterThan(0);
    });
});
