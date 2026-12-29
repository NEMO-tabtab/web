import { describe, expect, it } from "vitest";

import { EMPTY_FIELDS, cleanFields } from "./entry";
import {
    DAY_MS,
    DEFAULT_RULES,
    choiceOf,
    describeRules,
    judge,
    makeMatchup,
    normalizeRules,
    tally,
    type Vote,
} from "./vote";

const vote = (choice: Vote["choice"], voter = "a"): Vote => ({ voter, choice, proposedSide: "left", at: 0 });
const votes = (proposed: number, current: number, skipped = 0): Vote[] => [
    ...Array.from({ length: proposed }, (_, i) => vote("proposed", `p${i}`)),
    ...Array.from({ length: current }, (_, i) => vote("current", `c${i}`)),
    ...Array.from({ length: skipped }, (_, i) => vote("skip", `s${i}`)),
];

describe("tally", () => {
    it("변경·현재·건너뜀을 세고, 건너뛴 표는 세는 표에 넣지 않는다", () => {
        expect(tally(votes(3, 2, 4))).toEqual({ proposed: 3, current: 2, skipped: 4, counted: 5 });
        expect(tally([])).toEqual({ proposed: 0, current: 0, skipped: 0, counted: 0 });
    });
});

describe("judge — #303 의 초안값(5일·5표·60%)", () => {
    const T0 = 1_000_000;
    const soon = T0 + DAY_MS;
    const late = T0 + 5 * DAY_MS;

    it("표가 충분하고 변경 쪽이 60% 이상이면 통과한다 — 3대 2도 60%다", () => {
        expect(judge(votes(3, 2), T0, DEFAULT_RULES, soon)).toBe("accepted");
        expect(judge(votes(5, 0), T0, DEFAULT_RULES, soon)).toBe("accepted");
    });

    it("표가 충분하고 현재 쪽이 60% 이상이면 반려한다", () => {
        expect(judge(votes(2, 3), T0, DEFAULT_RULES, soon)).toBe("rejected");
        expect(judge(votes(0, 5), T0, DEFAULT_RULES, soon)).toBe("rejected");
    });

    it("표가 모자라면 기간이 남은 동안 기다린다 — 건너뛴 표는 모자란 표를 채우지 못한다", () => {
        expect(judge(votes(2, 2), T0, DEFAULT_RULES, soon)).toBe("pending");
        expect(judge(votes(2, 1, 10), T0, DEFAULT_RULES, soon)).toBe("pending");
        expect(judge([], T0, DEFAULT_RULES, soon)).toBe("pending");
    });

    it("기간이 끝났는데 정하지 못했으면 운영진에게 넘긴다", () => {
        expect(judge(votes(2, 2), T0, DEFAULT_RULES, late)).toBe("escalated");
        expect(judge([], T0, DEFAULT_RULES, late)).toBe("escalated");
    });

    it("비율이 비슷해 어느 쪽도 못 채우면 표가 많아도 기간까지 기다렸다가 운영진에게 넘긴다", () => {
        const rules = { ...DEFAULT_RULES, passRatio: 0.7 };

        expect(judge(votes(3, 3), T0, rules, soon)).toBe("pending");
        expect(judge(votes(3, 3), T0, rules, late)).toBe("escalated");
    });

    it("기간 안이라도 표와 비율을 채우면 바로 정해진다", () => {
        expect(judge(votes(4, 1), T0, DEFAULT_RULES, T0)).toBe("accepted");
    });
});

describe("규칙", () => {
    it("값을 알맞은 범위로 맞춘다 — 한쪽만 이길 수 있도록 비율은 0.5 보다 크다", () => {
        expect(normalizeRules({})).toEqual(DEFAULT_RULES);
        expect(normalizeRules({ minVotes: 0, passRatio: 0.3, days: 99 })).toEqual({
            minVotes: 1,
            passRatio: 0.51,
            days: 30,
        });
        expect(normalizeRules({ minVotes: 3.6, passRatio: 5, days: 0 })).toEqual({
            minVotes: 4,
            passRatio: 1,
            days: 1,
        });
    });

    it("한 줄로 말한다", () => {
        expect(describeRules(DEFAULT_RULES)).toBe(
            "5일 안에 5표 이상, 한쪽이 60% 이상이면 정해져요. 못 채우면 운영진이 봐요.",
        );
    });
});

describe("makeMatchup", () => {
    const current = cleanFields({ ...EMPTY_FIELDS, name: "스미스키", look: "야광" });
    const proposed = cleanFields({ ...EMPTY_FIELDS, name: "스미스키", look: "야광 연두빛", origin: "일본" });

    it("난수가 작으면 변경 신청이 왼쪽, 아니면 오른쪽에 놓인다", () => {
        const left = makeMatchup(current, proposed, () => 0.1);
        const right = makeMatchup(current, proposed, () => 0.9);

        expect(left).toMatchObject({ proposedSide: "left", left: proposed, right: current });
        expect(right).toMatchObject({ proposedSide: "right", left: current, right: proposed });
    });

    it("두 모양에서 다른 칸을 알려 준다 — 어느 쪽이 현재인지는 드러내지 않는다", () => {
        const matchup = makeMatchup(current, proposed, () => 0.1);

        expect(matchup.changed).toEqual(["origin", "look"]);
    });

    it("누른 쪽이 변경인지 현재인지 안다", () => {
        const matchup = makeMatchup(current, proposed, () => 0.1);

        expect(choiceOf(matchup, "left")).toBe("proposed");
        expect(choiceOf(matchup, "right")).toBe("current");
    });

    it("무작위로 놓으면 양쪽이 모두 나온다", () => {
        const sides = new Set(Array.from({ length: 50 }, () => makeMatchup(current, proposed).proposedSide));

        expect(sides).toEqual(new Set(["left", "right"]));
    });
});
