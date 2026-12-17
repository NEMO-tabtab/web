import { describe, expect, it } from "vitest";

import { EMPTY_FIELDS, cleanFields, type EntryFields } from "./entry";
import {
    castVote,
    emptyState,
    nowOf,
    pickRound,
    registerEntry,
    settle,
    simulateVotes,
    submitProposal,
    votableFor,
    withRules,
    withSkew,
    type CommunityState,
    type Proposal,
} from "./registry";
import { DAY_MS, DEFAULT_RULES, type Side } from "./vote";

const T0 = 1_700_000_000_000;

const counter = () => {
    let n = 0;
    return () => `id-${(n += 1)}`;
};

const fields = (change: Partial<EntryFields> = {}): EntryFields =>
    cleanFields({ ...EMPTY_FIELDS, name: "스미스키", ...change });

/** 항목 하나와 제안 하나가 있는 상태 */
function setup(change: Partial<EntryFields> = { look: "야광" }) {
    const ids = counter();
    const registered = registerEntry(emptyState(), fields({ look: "연두색" }), "서연", T0, ids);
    if (!registered.ok) throw new Error(registered.error);
    const proposed = submitProposal(
        registered.state,
        registered.entry.id,
        fields(change),
        "더 정확해요",
        "지민",
        T0,
        ids,
    );
    if (!proposed.ok) throw new Error(proposed.error);
    return { state: proposed.state, entry: registered.entry, proposal: proposed.proposal, ids };
}

/** 변경 신청이 `proposedSide` 에 보였을 때 `pick`("proposed"|"current")을 고른 표 */
const pick = (pickWhat: "proposed" | "current", proposedSide: Side = "left") => ({
    choice: "pick" as const,
    pickedSide: (pickWhat === "proposed" ? proposedSide : proposedSide === "left" ? "right" : "left") as Side,
    proposedSide,
});

function voteAll(state: CommunityState, proposal: Proposal, picks: ("proposed" | "current")[], at = T0 + 1000) {
    let current = state;
    picks.forEach((what, index) => {
        const result = castVote(
            current,
            proposal.id,
            `투표자${index}`,
            pick(what, index % 2 === 0 ? "left" : "right"),
            at,
        );
        if (!result.ok) throw new Error(result.error);
        current = result.state;
    });
    return current;
}

describe("registerEntry", () => {
    it("항목을 만들고 처음 모양을 기록에 남긴다", () => {
        const result = registerEntry(emptyState(), { name: " 바덕이 ", origin: "한국" }, "하준", T0, counter());

        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.entry).toMatchObject({ id: "id-1", version: 1, author: "하준", createdAt: T0 });
        expect(result.entry.fields.name).toBe("바덕이");
        expect(result.entry.history).toEqual([{ version: 1, fields: result.entry.fields, at: T0, by: "하준" }]);
        expect(result.state.entries).toHaveLength(1);
    });

    it("이름이 없으면 등록하지 않는다", () => {
        expect(registerEntry(emptyState(), { name: "  " }, "하준", T0)).toEqual({
            ok: false,
            error: "이름을 적어 주세요.",
        });
    });

    it("받은 상태를 바꾸지 않는다", () => {
        const before = emptyState();

        registerEntry(before, { name: "x" }, "a", T0);

        expect(before.entries).toEqual([]);
    });
});

describe("submitProposal", () => {
    it("고친 모양과 까닭을 제안으로 올리고, 그때의 현재 모양을 함께 적어 둔다", () => {
        const { proposal, entry } = setup();

        expect(proposal).toMatchObject({
            entryId: entry.id,
            baseVersion: 1,
            author: "지민",
            status: "pending",
            votes: [],
        });
        expect(proposal.base.look).toBe("연두색");
        expect(proposal.proposed.look).toBe("야광");
        expect(proposal.reason).toBe("더 정확해요");
    });

    it("항목이 없거나, 바뀐 것이 없거나, 까닭이 없으면 올리지 않는다", () => {
        const { state, entry } = setup();

        expect(submitProposal(state, "없는 것", fields(), "x", "a", T0)).toMatchObject({ ok: false });
        expect(submitProposal(state, entry.id, fields({ look: "연두색" }), "x", "a", T0)).toEqual({
            ok: false,
            error: "바뀐 것이 없어요. 고친 칸이 있어야 해요.",
        });
        expect(submitProposal(state, entry.id, fields({ look: "다름" }), "  ", "a", T0)).toEqual({
            ok: false,
            error: "왜 고치는지 한 줄을 적어 주세요.",
        });
        expect(submitProposal(state, entry.id, fields({ name: "" }), "x", "a", T0)).toEqual({
            ok: false,
            error: "이름을 적어 주세요.",
        });
    });

    it("같은 사람이 같은 제안을 또 올릴 수 없다. 다른 사람은 올릴 수 있다", () => {
        const { state, entry } = setup();

        expect(submitProposal(state, entry.id, fields({ look: "야광" }), "또", "지민", T0)).toEqual({
            ok: false,
            error: "같은 제안을 이미 올렸어요.",
        });
        expect(submitProposal(state, entry.id, fields({ look: "야광" }), "나도", "하준", T0).ok).toBe(true);
    });

    it("까닭은 120자까지만 둔다", () => {
        const { state, entry } = setup();
        const result = submitProposal(state, entry.id, fields({ look: "다름" }), "가".repeat(300), "a", T0);

        expect(result.ok && result.proposal.reason).toHaveLength(120);
    });
});

describe("votableFor · pickRound", () => {
    it("자기 제안과 이미 투표한 제안, 끝난 제안은 견줄 수 없다", () => {
        const { state, proposal } = setup();

        expect(votableFor(state, "나")).toHaveLength(1);
        expect(votableFor(state, "지민")).toHaveLength(0); // 자기 제안
        const voted = castVote(state, proposal.id, "나", pick("proposed"), T0);
        expect(voted.ok && votableFor(voted.state, "나")).toEqual([]);
        expect(votableFor({ ...state, proposals: [{ ...proposal, status: "accepted" }] }, "나")).toEqual([]);
    });

    it("견줄 것이 없으면 null 이고, 있으면 현재와 제안을 좌우에 놓는다", () => {
        const { state, entry, proposal } = setup();

        expect(pickRound(emptyState(), "나")).toBeNull();
        const round = pickRound(state, "나", () => 0.1);
        expect(round?.proposal.id).toBe(proposal.id);
        expect(round?.entry.id).toBe(entry.id);
        expect(round?.matchup.proposedSide).toBe("left");
        expect(round?.matchup.right.look).toBe("연두색");
        expect(pickRound(state, "나", () => 0.9)?.matchup.proposedSide).toBe("right");
    });

    it("견줄 제안이 여럿이면 무작위로 하나를 고른다", () => {
        const { state, entry, ids } = setup();
        const second = submitProposal(state, entry.id, fields({ look: "다른 모양" }), "두 번째", "하준", T0, ids);
        if (!second.ok) throw new Error(second.error);

        const first = pickRound(second.state, "나", () => 0)?.proposal.author;
        const last = pickRound(second.state, "나", () => 0.99)?.proposal.author;

        expect(new Set([first, last])).toEqual(new Set(["지민", "하준"]));
    });
});

describe("castVote", () => {
    it("누른 쪽이 변경이면 변경 표, 현재면 현재 표로 적고, 그때 변경이 보인 쪽을 함께 적는다", () => {
        const { state, proposal } = setup();

        const a = castVote(state, proposal.id, "나", pick("proposed", "left"), T0 + 1);
        const b = castVote(state, proposal.id, "나", pick("current", "right"), T0 + 2);

        expect(a.ok && a.state.proposals[0].votes).toEqual([
            { voter: "나", choice: "proposed", proposedSide: "left", at: T0 + 1 },
        ]);
        expect(b.ok && b.state.proposals[0].votes).toEqual([
            { voter: "나", choice: "current", proposedSide: "right", at: T0 + 2 },
        ]);
    });

    it("건너뛰면 건너뜀 표로 적고, 판정에는 세지 않는다", () => {
        const { state, proposal } = setup();

        const skipped = castVote(state, proposal.id, "나", { choice: "skip", proposedSide: "left" }, T0);

        expect(skipped.ok && skipped.state.proposals[0].votes[0].choice).toBe("skip");
        expect(skipped.ok && skipped.state.proposals[0].status).toBe("pending");
    });

    it("자기 제안에는 투표할 수 없고, 한 제안에 한 번만 투표한다", () => {
        const { state, proposal } = setup();

        expect(castVote(state, proposal.id, "지민", pick("proposed"), T0)).toEqual({
            ok: false,
            error: "자기가 올린 제안에는 투표할 수 없어요.",
        });
        const once = castVote(state, proposal.id, "나", pick("proposed"), T0);
        if (!once.ok) throw new Error(once.error);
        expect(castVote(once.state, proposal.id, "나", pick("current"), T0)).toEqual({
            ok: false,
            error: "이미 투표했어요.",
        });
    });

    it("없거나 끝난 제안에는 투표할 수 없다", () => {
        const { state, proposal } = setup();

        expect(castVote(state, "없는 것", "나", pick("proposed"), T0)).toMatchObject({ ok: false });
        const done = { ...state, proposals: [{ ...proposal, status: "rejected" as const }] };
        expect(castVote(done, proposal.id, "나", pick("proposed"), T0)).toEqual({
            ok: false,
            error: "이미 끝난 제안이에요.",
        });
    });
});

describe("판정이 항목에 미치는 것", () => {
    it("통과하면 현재 정보가 제안으로 바뀌고 버전이 오르고 기록이 남는다", () => {
        const { state, proposal, entry } = setup();

        const done = voteAll(state, proposal, ["proposed", "proposed", "current", "proposed", "current"]);

        const after = done.entries.find((each) => each.id === entry.id)!;
        expect(after.version).toBe(2);
        expect(after.fields.look).toBe("야광");
        expect(after.history.map((revision) => revision.version)).toEqual([1, 2]);
        expect(after.history[1]).toMatchObject({ by: "지민", proposalId: proposal.id });
        expect(done.proposals[0]).toMatchObject({ status: "accepted", decidedAt: T0 + 1000 });
    });

    it("반려되면 항목은 그대로다", () => {
        const { state, proposal, entry } = setup();

        const done = voteAll(state, proposal, ["current", "current", "proposed", "current", "proposed"]);

        expect(done.proposals[0].status).toBe("rejected");
        expect(done.entries.find((each) => each.id === entry.id)).toMatchObject({
            version: 1,
            fields: { look: "연두색" },
        });
    });

    it("표가 모자란 채 기간이 끝나면 운영진 심사로 넘어가고 항목은 그대로다", () => {
        const { state, proposal } = setup();
        const voted = voteAll(state, proposal, ["proposed", "current"]);

        const later = withSkew(voted, 5, nowOf(voted, T0 + 2000));

        expect(later.proposals[0].status).toBe("escalated");
        expect(later.entries[0].version).toBe(1);
        expect(withSkew(voted, 4, nowOf(voted, T0 + 2000)).proposals[0].status).toBe("pending");
    });

    it("한 제안이 통과하면 같은 항목의 다른 진행 중 제안은 stale 로 닫고, 다른 항목의 제안은 그대로 둔다", () => {
        const { state, entry, proposal, ids } = setup();
        const other = submitProposal(state, entry.id, fields({ look: "다른 모양" }), "두 번째", "하준", T0, ids);
        if (!other.ok) throw new Error(other.error);
        const second = registerEntry(other.state, fields({ name: "바덕이" }), "도윤", T0, ids);
        if (!second.ok) throw new Error(second.error);
        const elsewhere = submitProposal(
            second.state,
            second.entry.id,
            fields({ name: "바덕이", look: "노랑" }),
            "x",
            "지민",
            T0,
            ids,
        );
        if (!elsewhere.ok) throw new Error(elsewhere.error);

        const done = voteAll(elsewhere.state, proposal, ["proposed", "proposed", "proposed", "proposed", "proposed"]);

        const status = (id: string) => done.proposals.find((each) => each.id === id)?.status;
        expect(status(proposal.id)).toBe("accepted");
        expect(status(other.proposal.id)).toBe("stale");
        expect(status(elsewhere.proposal.id)).toBe("pending");
    });

    it("규칙을 바꾸면 진행 중인 제안을 새 규칙으로 다시 판정한다", () => {
        const { state, proposal } = setup();
        const voted = voteAll(state, proposal, ["proposed", "proposed"]);

        const looser = withRules(voted, { ...DEFAULT_RULES, minVotes: 2 }, T0 + 3000);

        expect(looser.proposals[0].status).toBe("accepted");
    });
});

describe("settle · nowOf", () => {
    it("판정할 것이 없으면 같은 내용이다", () => {
        const { state } = setup();

        expect(settle(state, T0 + 1).proposals).toEqual(state.proposals);
    });

    it("시험용 지금 시각은 실제 시각에 날수를 더한다", () => {
        expect(nowOf({ skewDays: 0 }, 100)).toBe(100);
        expect(nowOf({ skewDays: 2 }, 100)).toBe(100 + 2 * DAY_MS);
    });
});

describe("simulateVotes — 시험용", () => {
    it("쏠리는 쪽으로 표를 채워 판정까지 간다", () => {
        const { state, proposal } = setup();

        const done = simulateVotes(state, proposal.id, "proposed", 5, T0 + 1, () => 0.1);

        expect(done.proposals[0].status).toBe("accepted");
        expect(done.proposals[0].votes).toHaveLength(5);
    });

    it("현재 쪽으로 쏠리면 반려되고, 끝난 제안에는 더 던지지 않는다", () => {
        const { state, proposal } = setup();

        const done = simulateVotes(state, proposal.id, "current", 20, T0 + 1, () => 0.1);

        expect(done.proposals[0].status).toBe("rejected");
        expect(done.proposals[0].votes).toHaveLength(5);
    });
});
