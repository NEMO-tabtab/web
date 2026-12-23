import { describe, expect, it } from "vitest";

import { canSplit, splitDraft, type Draft } from "./samples";
import {
    EMPTY_SEEN,
    INTRO_CARDS,
    INTRO_LIMIT,
    INTRO_SINCE,
    TUTORIAL_STEPS,
    TUTORIAL_VERSION,
    changedSince,
    dueFor,
    isDue,
    markIntroSeen,
    markStepSeen,
    needsIntro,
    parseSeen,
    pendingSteps,
    seenUpTo,
    turnOff,
} from "./steps";
import { DEFAULT_STYLE, EMPTY_RECORD, parseRecord } from "./storage";

describe("안내 목록", () => {
    it("소개 카드는 세 장을 넘지 않는다", () => {
        expect(INTRO_CARDS.length).toBeGreaterThan(0);
        expect(INTRO_CARDS.length).toBeLessThanOrEqual(INTRO_LIMIT);
    });

    it("여러 개 한 번에 등록의 다섯 단계가 모두 있다", () => {
        expect(TUTORIAL_STEPS.map((step) => step.id)).toEqual(["album", "name-later", "together", "split", "inbox"]);
    });

    it("단계의 이름과 가리키는 자리의 이름표가 겹치지 않는다", () => {
        const ids = TUTORIAL_STEPS.map((step) => step.id);
        const anchors = TUTORIAL_STEPS.map((step) => step.anchor);
        expect(new Set(ids).size).toBe(ids.length);
        expect(new Set(anchors).size).toBe(anchors.length);
    });

    it("단계의 판은 지금 판을 넘지 않는다", () => {
        for (const step of TUTORIAL_STEPS) {
            expect(step.since, step.id).toBeGreaterThanOrEqual(1);
            expect(step.since, step.id).toBeLessThanOrEqual(TUTORIAL_VERSION);
        }
    });

    it("재촉하는 말을 쓰지 않는다(결정 기록 0013)", () => {
        const words = [
            ...INTRO_CARDS.flatMap((card) => [card.title, card.text]),
            ...TUTORIAL_STEPS.flatMap((step) => [step.title, step.text]),
        ].join(" ");
        expect(words).not.toMatch(/해 보세요|하세요|서둘러|지금 바로|놓치지/);
    });
});

describe("언제 보여 주나", () => {
    it("처음 쓰는 사람은 소개와 모든 단계를 본다", () => {
        expect(needsIntro(EMPTY_SEEN)).toBe(true);
        expect(pendingSteps(EMPTY_SEEN)).toHaveLength(TUTORIAL_STEPS.length);
    });

    it("본 단계는 다시 나오지 않는다", () => {
        const seen = markStepSeen(EMPTY_SEEN, "album");
        expect(dueFor(seen, "open-quick")).toEqual([]);
        expect(pendingSteps(seen).map((step) => step.id)).not.toContain("album");
    });

    it("본 뒤에 바뀐 단계만 다시 나온다", () => {
        const returning = seenUpTo(1);
        expect(needsIntro(returning)).toBe(false);
        expect(pendingSteps(returning).map((step) => step.id)).toEqual(["split"]);
        expect(changedSince(1).map((step) => step.id)).toEqual(["split"]);
    });

    it("지금 판까지 본 사람에게는 남은 것이 없다", () => {
        expect(pendingSteps(seenUpTo(TUTORIAL_VERSION))).toEqual([]);
    });

    it("안내를 끄면 아무 단계도 나오지 않지만, 본 기록은 남는다", () => {
        const seen = turnOff(markStepSeen(EMPTY_SEEN, "album"));
        expect(pendingSteps(seen)).toEqual([]);
        expect(seen.steps.album).toBe(TUTORIAL_VERSION);
    });

    it("한 순간에 부르는 단계만 고른다", () => {
        expect(dueFor(EMPTY_SEEN, "left-with-photos").map((step) => step.id)).toEqual(["inbox"]);
        expect(isDue(EMPTY_SEEN, { id: "split", since: 2 })).toBe(true);
    });

    it("소개를 보면 다시 나오지 않고, 소개가 바뀌면 다시 나온다", () => {
        const seen = markIntroSeen(EMPTY_SEEN);
        expect(needsIntro(seen)).toBe(false);
        expect(needsIntro(seen, INTRO_SINCE + 1)).toBe(true);
    });
});

describe("기기에 적은 값 읽기", () => {
    it("모양이 틀리면 처음 쓰는 사람으로 본다", () => {
        expect(parseSeen(null)).toEqual(EMPTY_SEEN);
        expect(parseSeen("x")).toEqual(EMPTY_SEEN);
        expect(parseSeen({ intro: "1", steps: { album: "2", nope: 1 }, off: "yes" })).toEqual(EMPTY_SEEN);
    });

    it("알맞은 값은 그대로 읽는다", () => {
        expect(parseSeen({ intro: 1, steps: { album: 2 }, off: true })).toEqual({
            intro: 1,
            steps: { album: 2 },
            off: true,
        });
    });

    it("시험 기록이 깨졌으면 처음 상태로 돌아간다", () => {
        expect(parseRecord(null)).toEqual(EMPTY_RECORD);
        expect(parseRecord("{")).toEqual(EMPTY_RECORD);
        expect(parseRecord(JSON.stringify({ style: "nope" })).style).toBe(DEFAULT_STYLE);
        expect(parseRecord(JSON.stringify({ style: "card", seen: { intro: 1 } }))).toEqual({
            style: "card",
            seen: { intro: 1, steps: {}, off: false },
        });
    });
});

describe("견본 사진 나눠 담기", () => {
    const drafts: Draft[] = [
        { key: "a", sample: "keyring", name: "" },
        { key: "b", sample: "keyrings3", name: "" },
        { key: "c", sample: "badge", name: "" },
    ];

    it("여럿 찍힌 사진만 나눌 수 있다", () => {
        expect(drafts.map(canSplit)).toEqual([false, true, false]);
    });

    it("고른 물건마다 한 줄이 되고, 순서는 그 자리에 남는다", () => {
        const next = splitDraft(drafts, "b", [3, 1]);
        expect(next.map((draft) => draft.key)).toEqual(["a", "b-1", "b-3", "c"]);
        expect(next.filter((draft) => draft.part !== undefined).every((draft) => !canSplit(draft))).toBe(true);
    });

    it("고른 것이 없거나 줄이 없으면 그대로 둔다", () => {
        expect(splitDraft(drafts, "b", [])).toEqual(drafts);
        expect(splitDraft(drafts, "z", [1])).toEqual(drafts);
    });
});
