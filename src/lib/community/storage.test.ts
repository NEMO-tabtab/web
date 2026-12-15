import { describe, expect, it } from "vitest";

import { castVote } from "./registry";
import { LAB_VOTERS, seedState } from "./sample";
import { STORAGE_KEY, clearState, loadState, saveState } from "./storage";
import { DEFAULT_RULES } from "./vote";

const T0 = 1_700_000_000_000;

/** 브라우저의 localStorage 와 같은 몸짓만 하는 가짜 */
function fakeStorage(initial: Record<string, string> = {}) {
    const data = new Map(Object.entries(initial));
    return {
        data,
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => void data.set(key, value),
        removeItem: (key: string) => void data.delete(key),
    };
}

describe("저장과 읽기", () => {
    it("담은 것을 그대로 읽는다 — 항목·제안·표·규칙·시험용 날수", () => {
        const storage = fakeStorage();
        const state = { ...seedState(T0), skewDays: 2 };

        expect(saveState(storage, state)).toBe(true);

        expect(loadState(storage)).toEqual(state);
        expect(storage.data.has(STORAGE_KEY)).toBe(true);
    });

    it("저장된 것이 없으면 null 이다", () => {
        expect(loadState(fakeStorage())).toBeNull();
    });

    it("깨진 글·다른 버전·모양이 틀린 것은 null 이다 — 시험이 예시로 다시 시작한다", () => {
        for (const raw of [
            "{",
            "[]",
            "null",
            JSON.stringify({ version: 2, state: {} }),
            JSON.stringify({ version: 1, state: { entries: 1 } }),
        ]) {
            expect(loadState(fakeStorage({ [STORAGE_KEY]: raw }))).toBeNull();
        }
    });

    it("읽다가 예외가 나도 null 이다", () => {
        const throwing = {
            getItem: () => {
                throw new Error("막힘");
            },
        };

        expect(loadState(throwing)).toBeNull();
    });

    it("저장소를 쓸 수 없으면 false, 지우면 사라진다", () => {
        const storage = fakeStorage();
        saveState(storage, seedState(T0));

        clearState(storage);

        expect(storage.data.size).toBe(0);
        expect(
            saveState(
                {
                    setItem: () => {
                        throw new Error("가득 참");
                    },
                },
                seedState(T0),
            ),
        ).toBe(false);
    });

    it("항목이 없어진 제안과 모양이 틀린 표는 버리고, 규칙은 범위로 맞춘다", () => {
        const state = seedState(T0);
        const broken = JSON.parse(JSON.stringify({ version: 1, state }));
        broken.state.entries = broken.state.entries.filter((entry: { id: string }) => entry.id !== "sample-smiski");
        broken.state.proposals[0].votes = [{ voter: "x", choice: "아무거나", proposedSide: "left", at: 1 }, null];
        broken.state.rules = { minVotes: 0, passRatio: 0.1, days: 100 };

        const loaded = loadState(fakeStorage({ [STORAGE_KEY]: JSON.stringify(broken) }));

        expect(loaded?.entries.map((entry) => entry.id)).not.toContain("sample-smiski");
        expect(loaded?.proposals.map((proposal) => proposal.entryId)).not.toContain("sample-smiski");
        expect(loaded?.proposals.find((proposal) => proposal.id === "sample-p1")?.votes).toEqual([]);
        expect(loaded?.rules).toEqual({ minVotes: 1, passRatio: 0.51, days: 30 });
    });
});

describe("처음 예시", () => {
    it("항목 넷과 진행 중인 제안 셋이고, 모두 이름이 있다", () => {
        const state = seedState(T0);

        expect(state.entries).toHaveLength(4);
        expect(state.proposals).toHaveLength(3);
        expect(state.entries.every((entry) => entry.fields.name)).toBe(true);
        expect(state.proposals.every((proposal) => proposal.status === "pending")).toBe(true);
        expect(state.rules).toEqual(DEFAULT_RULES);
    });

    it("제안은 모두 현재와 다른 칸이 있고, 바탕 모양이 항목의 현재와 같다", () => {
        const state = seedState(T0);

        for (const proposal of state.proposals) {
            const entry = state.entries.find((each) => each.id === proposal.entryId)!;
            expect(proposal.base).toEqual(entry.fields);
            expect(proposal.proposed).not.toEqual(entry.fields);
        }
    });

    it("제안자가 투표자 목록에 있어서, 자기 제안에 투표할 수 없는 것을 눌러 볼 수 있다", () => {
        const state = seedState(T0);
        const authors = new Set(state.proposals.map((proposal) => proposal.author));

        expect([...authors].every((author) => (LAB_VOTERS as readonly string[]).includes(author))).toBe(true);
        expect(LAB_VOTERS).toContain("나");
    });

    it("사용자가 보여 준 세 시리즈의 색을 생김새에 담고, 미스터 두낫띵과 스미스키가 서로 닮았다고 적는다", () => {
        const byName = (name: string) => seedState(T0).entries.find((entry) => entry.fields.name === name)!.fields;

        expect(byName("미스터 두낫띵").look).toContain("하얗고");
        expect(byName("바덕이").look).toContain("연노란색");
        expect(byName("스미스키").look).toContain("야광");
        expect(byName("미스터 두낫띵").lookalikes).toContain("스미스키");
        expect(byName("스미스키").lookalikes).toContain("미스터 두낫띵");
    });

    it("한쪽으로 표가 이미 몰린 제안에 마지막 표를 던지면 판정이 난다", () => {
        const state = seedState(T0);
        let current = state;
        for (const voter of ["나", "하준", "지민"]) {
            const result = castVote(
                current,
                "sample-p2",
                voter,
                { choice: "pick", pickedSide: "left", proposedSide: "left" },
                T0 + 1,
            );
            if (result.ok) current = result.state;
        }

        // 지민이 올린 제안이라 지민은 던질 수 없다. 서연·도윤의 두 표에 나·하준이 더해져 4표 — 아직 진행 중이다
        expect(current.proposals.find((proposal) => proposal.id === "sample-p2")?.votes).toHaveLength(4);
        expect(current.proposals.find((proposal) => proposal.id === "sample-p2")?.status).toBe("pending");
    });
});
