import { describe, expect, it } from "vitest";

import {
    distanceMeters,
    formatFloor,
    judge,
    nameKeys,
    nameSimilarity,
    normalizeAddress,
    parseFloors,
    profileOf,
    reconcile,
} from "../../../scripts/shops/dedupe.mjs";

/*
 * 가게 이름·주소는 모두 지어낸 것이다(가게A, 테스트로 …). 실제 가게 자료는 넣지 않는다.
 * 좌표는 서울 마포구 근처의 값을 조금씩 옮겨 썼다 — 위도 0.001도 ≈ 111m, 경도 0.001도 ≈ 88m.
 */
const BASE = { lat: 37.555, lng: 126.925 };
const shop = (over: Record<string, unknown> = {}) => ({
    name: "가게A 홍대점",
    address: "서울특별시 마포구 테스트로 1",
    floorNote: "2층",
    ...BASE,
    ...over,
});
const verdict = (a: Record<string, unknown>, b: Record<string, unknown>) =>
    judge(profileOf(a as never), profileOf(b as never));

describe("이름 비교용 글자", () => {
    it("공백·기호·대소문자·지점 표기('점')의 차이를 무시한다", () => {
        const same = ["가게A 홍대점", "가게A홍대", "가게a 홍대 점", "가게A-홍대점", "가게A·홍대 지점"].map(nameKeys);
        for (const keys of same) expect(keys).toEqual(["가게a홍대"]);
    });

    it("가챠·갓챠·가차, 샵·숍·shop 의 다른 표기를 같게 본다", () => {
        const spellings = ["가챠샵", "갓챠숍", "가차 샵", "GACHA shop"].map(nameKeys);
        for (const keys of spellings) expect(keys).toEqual(["가챠샵"]);
    });

    it("괄호 안 글자를 뺀 것과 넣은 것을 함께 돌려준다", () => {
        expect(nameKeys("가게A (가챠샵)")).toEqual(["가게a", "가게a가챠샵"]);
        expect(nameKeys("(주)가게A")).toEqual(["가게a", "주가게a"]);
        expect(nameKeys("(가챠샵)")).toEqual(["가챠샵"]);
    });

    it("남는 글자가 한 자뿐이면 '점'을 떼지 않는다", () => {
        expect(nameKeys("서점")).toEqual(["서점"]);
        expect(nameKeys("   ")).toEqual([]);
    });
});

describe("이름이 닮은 정도", () => {
    const score = (a: string, b: string) => nameSimilarity(nameKeys(a), nameKeys(b));

    it("정규화하면 같은 이름은 1이다", () => {
        expect(score("가게A 홍대점", "가게a홍대")).toBe(1);
    });

    it("한쪽이 다른 쪽에 들어 있으면 높다 — 지점 이름이 없는 쪽과 있는 쪽", () => {
        expect(score("가게A", "가게A 홍대점")).toBeGreaterThanOrEqual(0.85);
        // 짧은 이름이 두 글자뿐이면 들어 있어도 넉넉하게 보지 않는다
        expect(score("가챠", "가챠오션홍대")).toBeLessThan(0.6);
    });

    it("한두 글자 다른 이름은 비슷하다(0.6 이상, 같다고 하기엔 모자람)", () => {
        const near = score("가게A 홍대점", "가게A 홍익점");
        expect(near).toBeGreaterThanOrEqual(0.6);
        expect(near).toBeLessThan(0.85);
    });

    it("전혀 다른 이름은 0 에 가깝다", () => {
        expect(score("가게A", "뽑기천국")).toBeLessThan(0.3);
    });
});

describe("주소 비교용 글자", () => {
    it("시도 표기·공백·층·호·쉼표 뒤 상세를 무시한다", () => {
        const same = [
            "서울특별시 마포구 테스트로 1",
            "서울시 마포구 테스트로 1 3층",
            "서울 마포구 테스트로1, 301호",
            "서울특별시 마포구 테스트로 1 (서교동, 가게빌딩) 지하 1층",
            "04040 서울특별시 마포구 테스트로 1",
        ].map(normalizeAddress);
        for (const each of same) expect(each).toEqual({ sido: "서울", key: "마포구테스트로1" });
    });

    it("건물번호 뒤의 건물 이름은 뺀다", () => {
        expect(normalizeAddress("서울 마포구 테스트로 1 가게빌딩 2층 가게A").key).toBe("마포구테스트로1");
    });

    it("'29길' 같은 길 이름 속 숫자는 건물번호로 보지 않는다", () => {
        expect(normalizeAddress("서울 마포구 시험로29길 66").key).toBe("마포구시험로29길66");
        expect(normalizeAddress("서울 마포구 시험로29길66").key).toBe("마포구시험로29길66");
        expect(normalizeAddress("서울 마포구 시험로29길 66-2").key).toBe("마포구시험로29길66-2");
    });

    it("지번 주소는 동·번지까지 본다", () => {
        expect(normalizeAddress("서울시 마포구 서교동 123-4 2층").key).toBe("마포구서교동123-4");
    });

    it("구가 이어지는 시 이름(창원시 성산구)을 뗀다", () => {
        expect(normalizeAddress("경상남도 창원시 성산구 시험대로 5")).toEqual({ sido: "경남", key: "성산구시험대로5" });
        expect(normalizeAddress("경남 성산구 시험대로 5").key).toBe("성산구시험대로5");
    });

    it("시도가 없으면 시도 없이 돌려준다", () => {
        expect(normalizeAddress("마포구 테스트로 1")).toEqual({ sido: undefined, key: "마포구테스트로1" });
        expect(normalizeAddress("")).toEqual({ sido: undefined, key: "" });
    });
});

describe("층", () => {
    it.each([
        ["2층", [2]],
        ["2F", [2]],
        [" 2 ", [2]],
        ["지하 1층", [-1]],
        ["B1", [-1]],
        ["b1f", [-1]],
        ["지하", [-1]],
        ["지2", [-2]],
        ["-1층", [-1]],
        ["1~2층", [1, 2]],
        ["1층, 2층", [1, 2]],
        ["지하1~2층", [-1, 1, 2]],
    ])("%s → %j", (text, floors) => {
        expect([...(parseFloors(text) ?? [])].sort((a, b) => a - b)).toEqual(floors);
    });

    it.each(["", "건물 전체", "별관", "1층(지하철역 2번 출구)"])("읽을 수 없는 글자 '%s'", (text) => {
        expect(parseFloors(text)).toBeUndefined();
        expect(formatFloor(text)).toBeUndefined();
    });

    it("지도에 쓰는 글자로 바꾼다", () => {
        expect(formatFloor("3F")).toBe("3층");
        expect(formatFloor("B1")).toBe("지하 1층");
        expect(formatFloor("1~2층")).toBe("1~2층");
        expect(formatFloor("1층,3층")).toBe("1층, 3층");
        expect(formatFloor("지하1~2층")).toBe("지하 1층, 1층, 2층");
    });
});

describe("거리", () => {
    it("위도 0.001도는 약 111m 다", () => {
        const meters = distanceMeters({ lat: 37.555, lng: 126.925 }, { lat: 37.556, lng: 126.925 });
        expect(meters).toBeGreaterThan(110);
        expect(meters).toBeLessThan(112);
    });

    it("같은 곳은 0 이다", () => {
        expect(distanceMeters(BASE, BASE)).toBe(0);
    });
});

describe("같은 가게인지 가리기", () => {
    it("이름·주소가 같으면 같다 — 표기 차이는 무시한다", () => {
        const result = verdict(
            shop(),
            shop({ name: "가게a 홍대", address: "서울시 마포구 테스트로1 3층", floorNote: undefined }),
        );
        expect(result.verdict).toBe("same");
    });

    it("주소 글자가 달라도 이름이 같고 바로 옆(40m 안)이면 같다", () => {
        const result = verdict(shop(), shop({ address: "서울특별시 마포구 서교동 123-4", lat: BASE.lat + 0.0002 }));
        expect(result.verdict).toBe("same");
        expect(result.meters).toBeGreaterThan(20);
        expect(result.meters).toBeLessThan(25);
    });

    it("지점 이름이 없는 쪽과 있는 쪽도 같은 주소면 같다", () => {
        expect(verdict(shop({ name: "가게A" }), shop()).verdict).toBe("same");
    });

    it("이름이 같아도 멀리 떨어져 있으면 다른 지점이다", () => {
        const far = verdict(shop(), shop({ address: "서울특별시 마포구 시험로 9", lat: BASE.lat + 0.01 }));
        expect(far.verdict).toBe("different");
    });

    it("이름이 같고 주소는 다른데 가까우면(300m 안) 애매하다", () => {
        const near = verdict(shop(), shop({ address: "서울특별시 마포구 시험로 9", lat: BASE.lat + 0.0015 }));
        expect(near.verdict).toBe("maybe");
        expect(near.meters).toBeGreaterThan(100);
    });

    it("이름이 비슷하고 같은 주소면 애매하다", () => {
        expect(verdict(shop(), shop({ name: "가게A 홍익점" })).verdict).toBe("maybe");
    });

    it("이름과 주소가 같은데 층이 다르면 애매하다", () => {
        const result = verdict(shop({ floorNote: "2층" }), shop({ floorNote: "3층" }));
        expect(result.verdict).toBe("maybe");
        expect(result.reason).toContain("층이 다름");
    });

    it("층이 겹치면(1~2층과 2층) 층이 다르다고 보지 않는다", () => {
        expect(verdict(shop({ floorNote: "1~2층" }), shop({ floorNote: "2층" })).verdict).toBe("same");
    });

    it("같은 건물의 다른 층에 있는 다른 이름의 가게는 다른 가게다", () => {
        const result = verdict(shop(), shop({ name: "뽑기천국", floorNote: "4층" }));
        expect(result.verdict).toBe("different");
    });

    it("같은 주소·같은 층인데 이름만 아주 다르면 애매하다(이름이 바뀌었을 수 있다)", () => {
        const result = verdict(shop(), shop({ name: "뽑기천국" }));
        expect(result.verdict).toBe("maybe");
        expect(result.reason).toContain("같은 주소·같은 층");
    });

    it("이름의 숫자가 다르면(1호점·2호점) 다른 이름으로 본다", () => {
        const a = shop({ name: "가게A 1호점", floorNote: undefined });
        const b = shop({ name: "가게A 2호점", floorNote: undefined });
        expect(verdict(a, b).verdict).toBe("different");
    });

    it("좌표가 없는 줄도 이름·주소로 가린다", () => {
        const bare = { name: "가게A 홍대점", address: "서울 마포구 테스트로 1" };
        expect(verdict(bare, shop()).verdict).toBe("same");
        expect(verdict({ ...bare, address: "서울 마포구 시험로 9" }, shop()).verdict).toBe("different");
    });

    it("주소 글자가 같아도 좌표가 2km 넘게 떨어져 있으면 같다고 하지 않는다 — 이름까지 같으면 사람이 본다", () => {
        // 시도가 빠진 "중구 …" 주소가 다른 도시의 같은 글자 주소와 우연히 같아지는 경우 / 좌표를 잘못 적은 경우
        const noSido = shop({ address: "중구 시험로 1", name: "가게A 본점" });
        const daegu = shop({ address: "대구광역시 중구 시험로 1", name: "가게A 본점", lat: 35.87, lng: 128.6 });
        const far = verdict(noSido, daegu);
        expect(far.verdict).toBe("maybe");
        expect(far.reason).toContain("좌표가 멀리 떨어져 있음");
        // 이름이 다르면 그냥 다른 가게다
        expect(verdict(noSido, { ...daegu, name: "뽑기천국" }).verdict).toBe("different");
        // 좌표가 없으면 주소 글자만 보고 같다고 한다
        expect(verdict({ ...noSido, lat: undefined, lng: undefined }, daegu).verdict).toBe("same");
    });

    it("시도가 다르면 같은 주소 글자여도 다르다", () => {
        const busan = shop({ address: "부산광역시 마포구 테스트로 1", lat: undefined, lng: undefined });
        const seoul = shop({ lat: undefined, lng: undefined });
        expect(verdict(busan, seoul).verdict).toBe("different");
    });

    it("기준(40m·300m)을 바꿀 수 있다", () => {
        const a = shop();
        const b = shop({ address: "서울특별시 마포구 시험로 9", lat: BASE.lat + 0.0003 }); // 약 33m
        expect(judge(profileOf(a), profileOf(b)).verdict).toBe("same");
        expect(judge(profileOf(a), profileOf(b), { sameMeters: 10 }).verdict).toBe("maybe");
    });
});

describe("받은 줄을 이미 있는 가게와 합치기", () => {
    const known = (over: Record<string, unknown> = {}) => ({
        where: "후보" as const,
        review: "ok" as const,
        id: "kr-11-440-001",
        ...shop(),
        ...over,
    });

    it("이미 있는 곳과 같으면 합치고, 새 가게는 올리고, 애매한 곳은 따로 둔다", () => {
        const existing = [known()];
        const incoming = [
            { from: "a 2행", ...shop({ name: "가게a 홍대" }) },
            { from: "a 3행", ...shop({ name: "가게B", address: "서울특별시 마포구 시험로 9", lat: BASE.lat + 0.02 }) },
            { from: "a 4행", ...shop({ name: "가게A 홍익점" }) },
        ];
        const { added, merged, held } = reconcile(existing, incoming);
        expect(merged.map((each) => each.record.from)).toEqual(["a 2행"]);
        expect(merged[0].into).toMatchObject({ where: "후보", id: "kr-11-440-001", review: "ok" });
        expect(added.map((each) => each.from)).toEqual(["a 3행"]);
        expect(held.map((each) => each.record.from)).toEqual(["a 4행"]);
        expect(held[0].likes[0]).toMatchObject({ where: "후보", name: "가게A 홍대점", id: "kr-11-440-001" });
    });

    it("받은 줄끼리 겹치면 앞 줄 하나만 남기고 앞 줄에 없는 칸을 채운다", () => {
        const incoming = [
            { from: "a 2행", name: "가게C 홍대점", address: "서울 마포구 시험로 3" },
            {
                from: "a 7행",
                ...shop({ name: "가게c", address: "서울특별시 마포구 시험로 3 2층", lat: 37.56, lng: 126.93 }),
            },
        ];
        const { added, merged } = reconcile([], incoming);
        expect(added).toHaveLength(1);
        expect(added[0]).toMatchObject({ from: "a 2행", floorNote: "2층", lat: 37.56, lng: 126.93 });
        expect(merged).toHaveLength(1);
        expect(merged[0].into.where).toBe("이번 자료");
    });

    it("이미 있는 곳은 고치지 않는다 — 받은 줄에 더 많은 칸이 있어도", () => {
        const existing = [known({ floorNote: undefined, name: "검수한 이름" })];
        const copy = JSON.parse(JSON.stringify(existing));
        reconcile(existing, [{ from: "a 2행", ...shop({ name: "검수한 이름" }) }]);
        expect(existing).toEqual(copy);
    });

    it("보류한 줄과 같은 줄이 또 오면 그 보류한 줄에 합친다", () => {
        const incoming = [
            { from: "a 2행", ...shop({ name: "가게A 홍익점" }) },
            { from: "a 3행", ...shop({ name: "가게A 홍익점" }) },
        ];
        const { held, merged, added } = reconcile([known()], incoming);
        expect(held.map((each) => each.record.from)).toEqual(["a 2행"]);
        expect(merged.map((each) => each.record.from)).toEqual(["a 3행"]);
        expect(added).toEqual([]);
    });

    it("검수에서 뺀 곳과 같은 줄은 합치고 뺀 곳이라는 것을 알린다", () => {
        const existing = [known({ review: "no", note: "폐업", id: undefined })];
        const { merged, added } = reconcile(existing, [{ from: "a 2행", ...shop() }]);
        expect(added).toEqual([]);
        expect(merged[0].into).toMatchObject({ review: "no", note: "폐업" });
    });

    it("지도에 있는 굿즈샵과도 견준다", () => {
        const onMap = { where: "지도" as const, id: "kr-11-440-009", ...shop() };
        const { merged } = reconcile([onMap], [{ from: "a 2행", ...shop() }]);
        expect(merged[0].into).toMatchObject({ where: "지도", id: "kr-11-440-009" });
    });

    it("닮은 곳이 많아도 셋까지만 알려 준다", () => {
        const many = ["의", "이", "으", "우"].map((end, at) =>
            known({
                id: `kr-11-440-00${at + 1}`,
                name: `가게A 홍${end}점`,
                address: `서울특별시 마포구 시험로 ${at + 1}`,
            }),
        );
        const { held } = reconcile(many, [
            {
                from: "a 2행",
                ...shop({ name: "가게A 홍익점", address: "서울특별시 마포구 시험로 9", lat: BASE.lat + 0.0001 }),
            },
        ]);
        expect(held).toHaveLength(1);
        expect(held[0].likes).toHaveLength(3);
    });
});
