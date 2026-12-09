import { describe, expect, it } from "vitest";

import { mergeCandidates } from "../../../scripts/shops/candidates.mjs";
import {
    columnLetter,
    detectColumns,
    findHeaderRow,
    formatReport,
    knownPlaces,
    mergeHeld,
    planImport,
    readRecords,
    resolveHeld,
    toImportCandidate,
} from "../../../scripts/shops/list-import.mjs";
import { locate } from "../../../scripts/shops/regions.mjs";
import { applyReviewed } from "../../../scripts/shops/candidates.mjs";
import { shopListSchema } from "./schema";

/* 가게 이름·주소·전화번호는 모두 지어낸 것이다. 좌표는 서울·부산·대구 근처의 값이다 */

describe("주소에서 시도·시군구·시군구코드 찾기", () => {
    it.each([
        ["서울특별시 마포구 테스트로 1 3층", "서울특별시", "마포구", "11440"],
        ["서울시 마포구 테스트로 1", "서울특별시", "마포구", "11440"],
        ["서울 영등포구 시험로 3", "서울특별시", "영등포구", "11560"],
        ["부산 해운대구 시험로 1", "부산광역시", "해운대구", "26350"],
        ["부산광역시 기장군 시험로 1", "부산광역시", "기장군", "26710"],
        ["대구광역시 수성구 시험로 2", "대구광역시", "수성구", "27260"],
        ["대구시 군위군 시험로 2", "대구광역시", "군위군", "27720"],
        ["경남 창원시 성산구 시험대로 1", "경상남도", "창원시 성산구", "48123"],
        ["경상남도 창원시 마산합포구 시험로 1", "경상남도", "창원시 마산합포구", "48125"],
        ["마포구 테스트로 1", "서울특별시", "마포구", "11440"],
        ["창원시 진해구 시험로 1", "경상남도", "창원시 진해구", "48129"],
    ])("%s", (address, sido, sigungu, region) => {
        expect(locate(address)).toEqual({ ok: true, sido, sigungu, region });
    });

    it("서울·부산·대구에 같은 이름이 있는 구('중구')는 시도가 없으면 못 정한다", () => {
        const result = locate("중구 시험로 1");
        expect(result.ok).toBe(false);
        expect(result).toMatchObject({ reason: expect.stringContaining("시도를 알 수 없음") });
        expect(locate("대구 중구 시험로 1")).toMatchObject({ ok: true, region: "27110" });
        expect(locate("중구 시험로 1", { sido: "부산" })).toMatchObject({
            ok: true,
            sido: "부산광역시",
            region: "26110",
        });
    });

    it("엑셀의 시도·시군구·시군구코드 칸을 쓴다", () => {
        expect(locate("어딘가", { sido: "대구광역시", sigungu: "중구" })).toMatchObject({ ok: true, region: "27110" });
        expect(locate("어딘가", { region: "26350" })).toMatchObject({
            ok: true,
            sido: "부산광역시",
            sigungu: "해운대구",
        });
        // 표에 없는 시군구코드는 시도·시군구를 알 때만 받아들인다
        expect(locate("인천 중구 시험로 1", { region: "28110" })).toMatchObject({
            ok: true,
            sido: "인천광역시",
            sigungu: "중구",
            region: "28110",
        });
        expect(locate("어딘가", { region: "28110" }).ok).toBe(false);
    });

    it("표에 없는 지역은 짐작하지 않고 까닭을 알려 준다", () => {
        expect(locate("인천광역시 남동구 시험로 1")).toMatchObject({
            ok: false,
            reason: expect.stringContaining("시군구코드표에 없음"),
        });
        expect(locate("제주시 시험로 1")).toMatchObject({
            ok: false,
            reason: expect.stringContaining("시군구를 알 수 없음"),
        });
        expect(locate("서울특별시 시험로 1")).toMatchObject({
            ok: false,
            reason: expect.stringContaining("서울특별시 에서 시군구를 알 수 없음"),
        });
    });
});

describe("열 찾기", () => {
    it("엑셀 열 이름(가게명·주소·층·위도·경도…)을 알아본다", () => {
        const { index, used, missing } = detectColumns([
            "번호",
            "가게 이름",
            "지점",
            "소재지",
            "층수",
            "Latitude",
            "Longitude",
            "전화번호",
        ]);
        expect(index).toEqual({ name: 1, branch: 2, address: 3, floor: 4, lat: 5, lng: 6 });
        expect(missing).toEqual([]);
        expect(used.find((each) => each.key === "address")).toEqual({
            key: "address",
            label: "주소",
            header: "소재지",
            column: "D",
        });
        // 전화번호 같은 칸은 읽지 않는다
        expect(used.map((each) => each.header)).not.toContain("전화번호");
    });

    it("상가정보 CSV 의 머리글도 알아본다", () => {
        const header = [
            "상가업소번호",
            "상호명",
            "지점명",
            "상권업종대분류명",
            "상권업종소분류명",
            "시도명",
            "시군구코드",
            "시군구명",
            "도로명주소",
            "지번주소",
            "층정보",
            "경도",
            "위도",
        ];
        const { index } = detectColumns(header);
        expect(index).toEqual({
            name: 1,
            branch: 2,
            category: 4,
            sido: 5,
            region: 6,
            sigungu: 7,
            address: 8,
            floor: 10,
            lng: 11,
            lat: 12,
        });
    });

    it("도로명주소와 지번주소가 함께 있으면 도로명주소를 쓴다", () => {
        expect(detectColumns(["지번주소", "도로명주소", "이름"]).index.address).toBe(1);
    });

    it("공백·기호·대소문자 차이를 무시한다", () => {
        expect(detectColumns(["가 게 명", "도로명_주소"]).index).toEqual({ name: 0, address: 1 });
        expect(detectColumns(["Shop Name", "ADDRESS"]).index).toEqual({ name: 0, address: 1 });
        expect(detectColumns(["시/도", "시·군·구"]).index).toEqual({ sido: 0, sigungu: 1 });
    });

    it("이름이 다르면 --columns 로 짚는다 — 머리글 글자, 열 번호(1부터), 영어·한국어 칸 이름", () => {
        const header = ["매장", "어디", "몇 층", "y", "x"];
        const { index, problems } = detectColumns(header, {
            이름: "매장",
            address: "어디",
            floor: "3",
            위도: "y",
            lng: "x",
        });
        expect(index).toEqual({ name: 0, address: 1, floor: 2, lat: 3, lng: 4 });
        expect(problems).toEqual([]);
    });

    it("짚은 열이 없으면 알려 주고, 이름·주소가 없으면 빠졌다고 알려 준다", () => {
        const { problems, missing } = detectColumns(["가게명", "소재지"], { name: "없는열", address: "소재지" });
        expect(problems).toEqual(["'이름' 열로 짚은 '없는열' 를 머리글에서 찾지 못했습니다"]);
        expect(missing).toEqual(["name"]);
        expect(detectColumns(["가나다", "라마바"]).missing).toEqual(["name", "address"]);
    });

    it("한 열을 두 칸으로 쓰지 않는다 — 짚은 열이 먼저다", () => {
        const { index } = detectColumns(["상호", "주소", "지점명"], { branch: "상호" });
        expect(index.branch).toBe(0);
        expect(index.name).toBeUndefined();
    });

    it("엑셀 열 이름(A, B, … Z, AA)", () => {
        expect([0, 1, 25, 26, 27, 51, 52].map(columnLetter)).toEqual(["A", "B", "Z", "AA", "AB", "AZ", "BA"]);
    });

    it("제목 줄이 위에 있으면 머리글 줄을 찾는다", () => {
        const rows = [["2026 가게 목록"], [], ["가게명", "주소", "층"], ["가게A", "서울 마포구 테스트로 1", "2"]];
        expect(findHeaderRow(rows)).toBe(2);
        expect(
            findHeaderRow([
                ["가게명", "주소"],
                ["가게A", "서울"],
            ]),
        ).toBe(0);
        expect(findHeaderRow([])).toBe(0);
    });
});

const HEADER = ["가게명", "지점명", "주소", "층", "위도", "경도", "전화번호"];
const row = (...cells: string[]) => cells;

describe("표 → 가게 줄", () => {
    const read = (rows: string[][], columns = {}) => {
        const result = readRecords(rows, { file: "가게목록.xlsx", columns });
        if ("fatal" in result) throw new Error(result.fatal);
        return result;
    };

    it("지점명을 이름에 붙이고, 층을 지도 글자로 바꾸고, 시군구코드를 찾는다. 읽지 않는 칸(전화번호)은 남기지 않는다", () => {
        const { records } = read([
            HEADER,
            row("가게A", "홍대점", "서울특별시 마포구 테스트로 1", "2F", "37.555", "126.925", "02-000-0000"),
        ]);
        expect(records).toEqual([
            {
                from: "가게목록.xlsx 2행",
                name: "가게A 홍대점",
                address: "서울특별시 마포구 테스트로 1",
                floorNote: "2층",
                lat: 37.555,
                lng: 126.925,
                sido: "서울특별시",
                sigungu: "마포구",
                region: "11440",
            },
        ]);
        expect(JSON.stringify(records)).not.toContain("000-0000");
    });

    it("이름에 이미 든 지점명은 다시 붙이지 않는다", () => {
        const { records } = read([
            HEADER,
            row("가게A 홍대점", "홍대점", "서울 마포구 테스트로 1", "", "37.555", "126.925", ""),
        ]);
        expect(records[0].name).toBe("가게A 홍대점");
    });

    it("빈 줄은 읽은 줄로 세지 않고, 이름이나 주소가 없는 줄은 건너뛴 줄로 남긴다", () => {
        const {
            read: count,
            skipped,
            records,
        } = read([
            HEADER,
            row("", "", "", "", "", "", ""),
            row("", "", "서울 마포구 테스트로 1", "", "", "", ""),
            row("가게A", "", "", "", "", "", ""),
            row("가게B", "", "서울 마포구 테스트로 2", "", "", "", ""),
        ]);
        expect(count).toBe(3);
        expect(skipped).toEqual([
            { from: "가게목록.xlsx 3행", name: "", address: "서울 마포구 테스트로 1", reason: "이름이 없음" },
            { from: "가게목록.xlsx 4행", name: "가게A", address: "", reason: "주소가 없음" },
        ]);
        expect(records).toHaveLength(1);
    });

    it("좌표가 한국 밖이거나 읽을 수 없거나 하나만 있으면 쓰지 않고 까닭을 남긴다", () => {
        const { records } = read([
            HEADER,
            row("가게A", "", "서울 마포구 테스트로 1", "", "126.925", "37.555", ""), // 위도·경도가 바뀜
            row("가게B", "", "서울 마포구 테스트로 2", "", "37.555°", "126.925", ""),
            row("가게C", "", "서울 마포구 테스트로 3", "", "37.555", "", ""),
            row("가게D", "", "서울 마포구 테스트로 4", "", "", "", ""),
        ]);
        expect(records.map((each) => [each.lat, each.problem])).toEqual([
            [undefined, "좌표가 한국 밖입니다(위도·경도 열이 바뀌었는지 확인)"],
            [undefined, "좌표를 읽을 수 없음(37.555°)"],
            [undefined, "위도·경도 중 하나만 있음"],
            [undefined, undefined],
        ]);
    });

    it("시군구를 알 수 없는 주소는 까닭을 남긴다", () => {
        const { records } = read([HEADER, row("가게A", "", "인천광역시 남동구 시험로 1", "", "37.4", "126.7", "")]);
        expect(records[0].region).toBeUndefined();
        expect(records[0].regionProblem).toContain("시군구코드표에 없음");
    });

    it("시도·시군구·시군구코드 칸이 있으면 그것을 쓴다", () => {
        const { records } = read([
            ["가게명", "주소", "시군구코드", "시도명", "시군구명", "업종"],
            row("가게A", "시험로 1", "27110", "대구광역시", "중구", "장난감 소매업"),
        ]);
        expect(records[0]).toMatchObject({
            sido: "대구광역시",
            sigungu: "중구",
            region: "27110",
            category: "장난감 소매업",
        });
    });

    it("읽지 못하는 층 글자는 층 없이 처리하고 세어 둔다", () => {
        const { records, floorUnread } = read([
            HEADER,
            row("가게A", "", "서울 마포구 테스트로 1", "건물 전체", "37.555", "126.925", ""),
        ]);
        expect(records[0].floorNote).toBeUndefined();
        expect(floorUnread).toBe(1);
    });

    it("제목 줄이 머리글 위에 있어도 읽고, --header-row 로 줄을 정할 수도 있다", () => {
        const rows = [["가게 목록"], HEADER, row("가게A", "", "서울 마포구 테스트로 1", "", "37.555", "126.925", "")];
        const auto = read(rows);
        expect(auto.headerRow).toBe(2);
        expect(auto.records[0].from).toBe("가게목록.xlsx 3행");
        const forced = readRecords(rows, { file: "가게목록.xlsx", headerRow: 2 });
        expect("records" in forced && forced.records).toHaveLength(1);
    });

    it("이름·주소 열을 찾지 못하면 읽은 머리글과 해결 방법을 알려 준다", () => {
        const result = readRecords(
            [
                ["가나다", "라마바"],
                ["a", "b"],
            ],
            { file: "가게목록.xlsx" },
        );
        expect(result).toMatchObject({ fatal: expect.stringContaining("'이름·주소' 열을 찾지 못했습니다") });
        expect(result).toMatchObject({ fatal: expect.stringContaining("가나다, 라마바") });
        expect(result).toMatchObject({ fatal: expect.stringContaining("--columns") });
    });
});

describe("후보 파일에 올리는 모양", () => {
    it("상가정보 후보와 같은 칸을 쓰고, 까닭은 list, 걸린 낱말 자리에는 받은 곳을 적는다", () => {
        const candidate = toImportCandidate({
            from: "가게목록.xlsx 5행",
            name: "가게A 홍대점",
            address: "서울특별시 마포구 테스트로 1",
            floorNote: "2층",
            category: "장난감 소매업",
            lat: 37.555,
            lng: 126.925,
            sido: "서울특별시",
            sigungu: "마포구",
            region: "11440",
        });
        expect(Object.keys(candidate)).toEqual([
            "review",
            "kind",
            "matched",
            "name",
            "address",
            "lat",
            "lng",
            "sido",
            "sigungu",
            "region",
            "category",
            "floorNote",
        ]);
        expect(candidate).toMatchObject({ review: "todo", kind: "list", matched: "가게목록.xlsx 5행" });
        expect("sourceId" in candidate).toBe(false);
    });
});

describe("계획 세우기", () => {
    const index = {
        shops: [{ id: "nemo-virtual", name: "예시", address: "없음", lat: 37.5, lng: 127, layoutVersion: 1 }],
    };
    const candidates = [
        {
            review: "ok",
            id: "kr-11-440-001",
            region: "11440",
            name: "가게A 홍대점",
            address: "서울특별시 마포구 테스트로 1",
            floorNote: "2층",
            lat: 37.555,
            lng: 126.925,
        },
        {
            review: "no",
            note: "폐업",
            region: "11440",
            name: "가게Z",
            address: "서울특별시 마포구 시험로 7",
            lat: 37.56,
            lng: 126.93,
        },
    ];
    const known = knownPlaces(index, candidates);

    const rows = [
        HEADER,
        row("가게A", "홍대점", "서울 마포구 테스트로 1 3층", "2", "37.5551", "126.9251", "02-000-0000"), // 이미 있음
        row("가게B", "해운대점", "부산광역시 해운대구 시험로 5", "1층", "35.16", "129.16", ""), // 새 후보
        row("가게C", "", "대구광역시 중구 시험로 8", "지하 1층", "35.87", "128.6", ""), // 새 후보
        row("가게D", "", "서울 마포구 시험로 11", "", "", "", ""), // 좌표 없음
        row("가게E", "", "인천광역시 남동구 시험로 1", "", "37.4", "126.7", ""), // 지역 모름
        row("", "", "서울 마포구 시험로 12", "", "37.55", "126.92", ""), // 이름 없음
        row("가게b", "해운대", "부산 해운대구 시험로 5", "", "35.1601", "129.1601", ""), // 받은 줄끼리 겹침
        row("가게A", "홍익점", "서울 마포구 테스트로 1", "2층", "37.5551", "126.9251", ""), // 애매
        row("가게F", "", "서울 마포구 시험로 13", "", "126.92", "37.55", ""), // 좌표 바뀜
        row("가게Z", "", "서울 마포구 시험로 7", "", "37.56", "126.93", ""), // 검수에서 뺀 곳
        row("", "", "", "", "", "", ""),
    ];
    const plan = planImport({ tables: [{ file: "가게목록.xlsx", rows }], known });

    it("읽은 줄을 합침·애매·새 후보·건너뜀으로 빠짐없이 나눈다", () => {
        expect(plan.counts).toEqual({ read: 10, skipped: 4, mergedExisting: 2, mergedInList: 1, held: 1, added: 2 });
        const { read, skipped, mergedExisting, mergedInList, held, added } = plan.counts;
        expect(read).toBe(skipped + mergedExisting + mergedInList + held + added);
    });

    it("새 후보는 검수 전(todo)으로, 시군구코드와 층까지 채워 올린다", () => {
        expect(plan.candidates.map((each) => [each.name, each.region, each.floorNote, each.matched])).toEqual([
            ["가게B 해운대점", "26350", "1층", "가게목록.xlsx 3행"],
            ["가게C", "27110", "지하 1층", "가게목록.xlsx 4행"],
        ]);
        expect(plan.candidates.every((each) => each.review === "todo" && each.kind === "list")).toBe(true);
    });

    it("받은 줄끼리 겹친 줄은 앞 줄에 합친다", () => {
        expect(plan.merged.inList).toHaveLength(1);
        expect(plan.merged.inList[0].record.from).toBe("가게목록.xlsx 8행");
    });

    it("애매한 줄은 올리지 않고 닮은 곳과 까닭을 함께 둔다", () => {
        expect(plan.held).toHaveLength(1);
        expect(plan.held[0]).toMatchObject({
            decision: "todo",
            incoming: { name: "가게A 홍익점", matched: "가게목록.xlsx 9행" },
        });
        expect(plan.held[0].likes[0]).toMatchObject({ where: "후보", id: "kr-11-440-001", name: "가게A 홍대점" });
    });

    it("건너뛴 줄은 까닭과 함께 남는다", () => {
        expect(plan.skipped.map((each) => [each.from, each.reason.split("(")[0]])).toEqual([
            ["가게목록.xlsx 7행", "이름이 없음"],
            ["가게목록.xlsx 5행", "좌표가 없음"],
            ["가게목록.xlsx 6행", "인천광역시는 시군구코드표에 없음"],
            ["가게목록.xlsx 10행", "좌표가 한국 밖입니다"],
        ]);
    });

    it("검수에서 뺀 곳과 같은 줄은 올리지 않고 보고에 따로 나온다", () => {
        const rejected = plan.merged.existing.filter((each) => each.into.review === "no");
        expect(rejected).toHaveLength(1);
        expect(formatReport(plan)).toContain("예전에 검수에서 뺀 곳과 같아서 올리지 않은 줄");
        expect(formatReport(plan)).toContain("가게Z (가게목록.xlsx 11행) | 가게Z — 폐업");
    });

    it("읽지 않는 칸(전화번호)은 계획 어디에도 없다", () => {
        expect(JSON.stringify(plan)).not.toContain("000-0000");
    });

    it("합칠지 확인에서 같은 가게로 정한 줄은 다시 묻지 않고 합친 줄로 센다", () => {
        const settled = planImport({
            tables: [{ file: "가게목록.xlsx", rows }],
            known,
            settled: new Set(["가게A 홍익점|서울 마포구 테스트로 1"]),
        });
        expect(settled.counts).toEqual({ read: 10, skipped: 4, mergedExisting: 3, mergedInList: 1, held: 0, added: 2 });
        expect(settled.held).toEqual([]);
        expect(settled.merged.existing.map((each) => each.into.where)).toContain("확인 결과");
    });

    it("올린 뒤 같은 파일을 다시 넣으면 새로 올릴 것이 없다", () => {
        const first = mergeCandidates(candidates as never, plan.candidates as never, []).candidates;
        const again = planImport({ tables: [{ file: "가게목록.xlsx", rows }], known: knownPlaces(index, first) });
        expect(again.counts.added).toBe(0);
        expect(again.counts.mergedExisting).toBeGreaterThanOrEqual(plan.counts.mergedExisting + plan.counts.added);
    });

    it("올린 후보를 모두 통과시켜도 굿즈샵 목록 형식에 맞는다", () => {
        const all = [...plan.candidates, ...plan.held.map((each) => each.incoming)].map((each) => ({
            ...each,
            review: "ok" as const,
        }));
        const { index: next } = applyReviewed({ schemaVersion: 1, shops: [] }, all);
        const parsed = shopListSchema.safeParse(next);
        expect(parsed.success ? null : parsed.error.issues[0]).toBeNull();
    });

    it("여러 파일을 한꺼번에 넣으면 파일 사이의 중복도 합친다", () => {
        const two = planImport({
            tables: [
                {
                    file: "가.xlsx",
                    rows: [HEADER, row("가게B", "해운대점", "부산 해운대구 시험로 5", "1층", "35.16", "129.16", "")],
                },
                {
                    file: "나.csv",
                    rows: [
                        ["상호명", "도로명주소", "위도", "경도"],
                        row("가게b 해운대", "부산광역시 해운대구 시험로 5", "35.1601", "129.1601"),
                    ],
                },
            ],
            known: [],
        });
        expect(two.counts).toMatchObject({ read: 2, added: 1, mergedInList: 1 });
        expect(two.files.map((each) => each.file)).toEqual(["가.xlsx", "나.csv"]);
    });

    it("이름·주소 열을 못 찾으면 어느 파일인지 알려 주고 멈춘다", () => {
        expect(() =>
            planImport({
                tables: [
                    {
                        file: "엉뚱.csv",
                        rows: [
                            ["가", "나"],
                            ["1", "2"],
                        ],
                    },
                ],
                known: [],
            }),
        ).toThrow(/엉뚱\.csv.*열을 찾지 못했습니다/);
    });
});

describe("결과 보고", () => {
    const rows = [
        HEADER,
        row("가게B", "", "부산 해운대구 시험로 5", "1층", "35.16", "129.16", ""),
        row("가게D", "", "서울 마포구 시험로 11", "", "", "", ""),
    ];
    const plan = planImport({ tables: [{ file: "가게목록.xlsx", rows }], known: [] });

    it("읽은 줄·합침·애매·새 후보·건너뜀을 표 하나로 보여 준다", () => {
        const report = formatReport(plan);
        expect(report).toContain("## 가게 목록 가져오기 결과");
        expect(report).toContain("| 읽은 줄 | 2 |");
        expect(report).toContain("| 이미 있어서 합침 (지도·검수 파일·확인 결과) | 0 |");
        expect(report).toContain("| 받은 줄끼리 겹쳐서 합침 | 0 |");
        expect(report).toContain("| 합칠지 확인 (애매해서 따로 둠) | 0 |");
        expect(report).toContain("| 새 후보 (검수 전) | 1 |");
        expect(report).toContain("| 건너뜀 | 1 |");
    });

    it("읽은 열과 건너뛴 까닭, 새 후보를 보여 준다", () => {
        const report = formatReport(plan);
        expect(report).toContain("**가게목록.xlsx** — 머리글 1행에서 읽은 열");
        expect(report).toContain("이름 ← '가게명'(A)");
        expect(report).toContain("주소 ← '주소'(C)");
        expect(report).toContain("| 가게목록.xlsx 3행 | 가게D | 좌표가 없음(위도·경도를 채워 다시 넣어 주세요) |");
        expect(report).toContain("- 가게B — 부산 해운대구 시험로 5 1층 (해운대구)");
    });

    it("미리보기에는 파일을 바꾸지 않았다고 적는다", () => {
        expect(formatReport(plan, { dryRun: true })).toContain("미리보기(파일은 바꾸지 않았습니다)");
    });

    it("목록이 길면 앞의 몇 곳만 보여 주고 나머지는 센다", () => {
        const many = planImport({
            tables: [
                {
                    file: "많음.csv",
                    rows: [
                        ["가게명", "주소", "위도", "경도"],
                        ...Array.from({ length: 5 }, (_, at) =>
                            row(
                                `가게${"ABCDE"[at]}${at}`,
                                `서울 마포구 시험로 ${at + 1}`,
                                String(37.5 + at * 0.01),
                                "126.9",
                            ),
                        ),
                    ],
                },
            ],
            known: [],
        });
        expect(formatReport(many, { listLimit: 2 })).toContain("…외 3곳");
    });
});

describe("합칠지 확인 목록", () => {
    const entry = (name: string, decision = "todo") => ({
        decision,
        reason: "이유",
        likes: [],
        incoming: { name, address: `${name} 주소`, review: "todo" },
    });

    it("새로 생긴 항목만 더하고, 이미 있는 항목(같은 이름·주소)의 결정은 지킨다", () => {
        const { held, added } = mergeHeld([entry("가게A", "same")], [entry("가게A"), entry("가게B")]);
        expect(held.map((each) => [each.incoming.name, each.decision])).toEqual([
            ["가게A", "same"],
            ["가게B", "todo"],
        ]);
        expect(added.map((each) => each.incoming.name)).toEqual(["가게B"]);
    });

    it("same 은 올리지 않고, different 는 후보로 올리고, todo 는 남긴다", () => {
        const { keep, addCandidates, dropped } = resolveHeld([
            entry("가게A", "same"),
            entry("가게B", "different"),
            entry("가게C", "todo"),
        ]);
        expect(dropped.map((each) => each.incoming.name)).toEqual(["가게A"]);
        expect(addCandidates.map((each) => each.name)).toEqual(["가게B"]);
        expect(keep.map((each) => each.incoming.name)).toEqual(["가게C"]);
    });

    it("같은 줄이 여러 번 올라 있어도 한 곳으로 센다 — 하나라도 same 이면 올리지 않는다", () => {
        const { addCandidates } = resolveHeld([
            entry("가게A", "different"),
            entry("가게A", "different"),
            entry("가게B", "different"),
            entry("가게B", "same"),
        ]);
        expect(addCandidates.map((each) => each.name)).toEqual(["가게A"]);
    });

    it("decision 이 todo·same·different 가 아니면 어느 항목인지 알리고 멈춘다", () => {
        expect(() => resolveHeld([entry("가게A", "maybe")])).toThrow(
            "decision 은 todo · same · different 중 하나여야 합니다: '가게A'(maybe)",
        );
    });
});
