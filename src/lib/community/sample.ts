/**
 * 시험 화면의 처음 예시(#503). 시험이 끝나면 함께 지운다.
 *
 * 생김새는 사용자가 2026-12-15 에 보여 준 그림과 말만 옮겼다(미스터 두낫띵은 흰색, 바덕이는 노란색, 스미스키는 형광색).
 * 스미스키의 구성은 팀 도감(`public/shops/series.json`)에 적힌 시리즈 이름이다. 확인하지 못한 것은 적지 않았다.
 */

import { cleanFields, type EntryFields } from "./entry";
import { DEFAULT_RULES, DAY_MS, type Vote } from "./vote";
import { settle, type CommunityState, type Entry, type Proposal } from "./registry";

/** 시험에서 번갈아 가며 눌러 볼 수 있는 사람들 — 자기가 올린 제안에는 투표할 수 없는 것도 이렇게 본다 */
export const LAB_VOTERS = ["나", "지민", "하준", "서연", "도윤"] as const;

const DONOTHING: Partial<EntryFields> = {
    type: "시리즈",
    name: "미스터 두낫띵",
    aliases: ["Mr. Donothing"],
    origin: "한국",
    kind: "피규어",
    look: "하얗고 매끈한 콩(유령) 모양 몸, 머리가 몸에 이어짐, 점 눈 두 개, 입 없음",
    lookalikes: ["스미스키"],
    sources: ["사용자가 보여 준 그림(2026-12-15)"],
};

const BADUGI: Partial<EntryFields> = {
    type: "시리즈",
    name: "바덕이",
    origin: "한국",
    kind: "피규어",
    look: "연노란색의 둥글고 통통한 오리 모양, 주황 부리와 작은 주황 발",
    sources: ["사용자가 보여 준 그림(2026-12-15)"],
};

const SMISKI: Partial<EntryFields> = {
    type: "시리즈",
    name: "스미스키",
    aliases: ["Smiski", "スミスキ"],
    origin: "일본",
    maker: "Dreams Inc.",
    kind: "피규어",
    look: "둥근 머리와 점 눈의 작은 사람 모양, 야광(연한 연두빛 노랑), 상자나 그림에 SMISKI 글자",
    lookalikes: ["미스터 두낫띵"],
    sources: ["사용자가 보여 준 홍보 사진(2026-12-15)"],
};

const CAT: Partial<EntryFields> = {
    type: "시리즈",
    name: "(예시) 졸린 고양이",
    aliases: ["(例) ねむねこ"],
    origin: "한국",
    maker: "(예시) 네모토이",
    kind: "피규어",
    look: "(예시) 눈을 감고 웅크린 고양이",
    lineup: ["낮잠", "하품", "기지개"],
    sources: ["형식을 보여 주는 예시예요"],
};

function entry(id: string, input: Partial<EntryFields>, author: string, at: number): Entry {
    const fields = cleanFields(input);
    return {
        id,
        fields,
        version: 1,
        author,
        createdAt: at,
        updatedAt: at,
        history: [{ version: 1, fields, at, by: author }],
    };
}

function proposal(
    id: string,
    target: Entry,
    change: Partial<EntryFields>,
    reason: string,
    author: string,
    at: number,
    votes: Vote[] = [],
): Proposal {
    return {
        id,
        entryId: target.id,
        baseVersion: target.version,
        base: target.fields,
        proposed: cleanFields({ ...target.fields, ...change }),
        reason,
        author,
        createdAt: at,
        votes,
        status: "pending",
    };
}

/** 처음 예시 — 항목 넷과, 바로 견주어 볼 수 있는 고치기 제안 셋 */
export function seedState(at: number): CommunityState {
    const donothing = entry("sample-donothing", DONOTHING, "지민", at - 6 * DAY_MS);
    const badugi = entry("sample-badugi", BADUGI, "하준", at - 5 * DAY_MS);
    const smiski = entry("sample-smiski", SMISKI, "서연", at - 5 * DAY_MS);
    const cat = entry("sample-cat", CAT, "도윤", at - 4 * DAY_MS);

    const proposals = [
        proposal(
            "sample-p1",
            donothing,
            {
                look: "하얗고 매끈한 길쭉한 콩(유령) 모양, 점 눈 두 개, 입 없음, 가는 팔이 몸 옆으로 내려옴",
                note: "일러스트 중에는 체중계 위에 서 있는 그림도 있어요",
            },
            "팔 모양과 일러스트를 더 정확히 적었어요",
            "하준",
            at - 2 * DAY_MS,
        ),
        proposal(
            "sample-p2",
            smiski,
            {
                lineup: ["욕실", "베드", "드레싱", "운동", "리빙", "뮤지엄", "화장실", "워크", "요가"],
                sources: ["사용자가 보여 준 홍보 사진(2026-12-15)", "팀 도감(series.json)의 시리즈 이름"],
            },
            "구성 칸이 비어 있어서 도감에 있는 시리즈 이름을 넣었어요",
            "지민",
            at - DAY_MS,
            [
                { voter: "서연", choice: "proposed", proposedSide: "left", at: at - DAY_MS / 2 },
                { voter: "도윤", choice: "proposed", proposedSide: "right", at: at - DAY_MS / 3 },
            ],
        ),
        proposal(
            "sample-p3",
            cat,
            { origin: "미국", maker: "(예시) 다른회사" },
            "(예시) 일부러 틀리게 쓴 제안이에요 — 반려되는 모습을 보려는 것",
            "하준",
            at - DAY_MS,
        ),
    ];

    return settle({ entries: [donothing, badugi, smiski, cat], proposals, rules: DEFAULT_RULES, skewDays: 0 }, at);
}
