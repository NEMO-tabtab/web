/**
 * 함께 만드는 굿즈 정보의 등록·고치기 제안·투표·판정(#503). 모두 순수 함수다 — 상태를 받아 새 상태를 돌려준다.
 * 서버가 없는 시험에서는 이 기기의 `localStorage` 에 담고(`./storage`), 서버를 붙이면 같은 규칙을 서버가 맡는다(#97, #303).
 *
 * 흐름:
 *   등록   누구나 초안을 올린다 → 바로 항목이 된다(초안으로 쓰인다)
 *   제안   이미 있는 항목을 고친 모양과 까닭 한 줄을 올린다 → 투표를 받는다
 *   투표   현재와 제안을 좌우에 무작위로 놓고 더 나은 쪽을 고른다(`./vote`)
 *   판정   규칙을 채우면 제안이 통과(현재 정보가 바뀜)·반려되고, 기간이 끝나도 못 채우면 운영진이 본다
 */

import { cleanFields, diffKeys, validateFields, type EntryFields } from "./entry";
import {
    DEFAULT_RULES,
    DAY_MS,
    choiceOf,
    judge,
    makeMatchup,
    type Choice,
    type Decision,
    type Matchup,
    type Side,
    type Vote,
    type VoteRules,
} from "./vote";

export interface Revision {
    version: number;
    fields: EntryFields;
    at: number;
    by: string;
    /** 이 모양이 된 제안. 처음 등록한 모양이면 없다 */
    proposalId?: string;
}

export interface Entry {
    id: string;
    fields: EntryFields;
    /** 1 에서 시작해 제안이 통과할 때마다 1 씩 는다 */
    version: number;
    author: string;
    createdAt: number;
    updatedAt: number;
    history: Revision[];
}

/** stale = 다른 제안이 먼저 통과해서 바탕이 달라졌다 — 새 모양에서 다시 제안해야 한다 */
export type ProposalStatus = Decision | "stale";

export interface Proposal {
    id: string;
    entryId: string;
    /** 제안할 때의 현재 버전 */
    baseVersion: number;
    base: EntryFields;
    proposed: EntryFields;
    /** 왜 고치나요 — 한 줄 */
    reason: string;
    author: string;
    createdAt: number;
    votes: Vote[];
    status: ProposalStatus;
    decidedAt?: number;
}

export interface CommunityState {
    entries: Entry[];
    proposals: Proposal[];
    rules: VoteRules;
    /** 시험용: 지금 시각에 더하는 날수 — "기간 끝내기"를 눌러 운영진 심사로 넘어가는 것을 본다 */
    skewDays: number;
}

export const emptyState = (): CommunityState => ({ entries: [], proposals: [], rules: DEFAULT_RULES, skewDays: 0 });

export type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

const newId = () => globalThis.crypto.randomUUID();

/** 시험에서 보는 지금 시각 — 실제 시각에 `skewDays` 를 더한다 */
export const nowOf = (state: Pick<CommunityState, "skewDays">, real: number) => real + state.skewDays * DAY_MS;

export const REASON_MAX = 120;

/** 새 항목을 등록한다(초안). 이름이 없으면 등록하지 않는다 */
export function registerEntry(
    state: CommunityState,
    input: Partial<EntryFields>,
    author: string,
    at: number,
    makeId: () => string = newId,
): Result<{ state: CommunityState; entry: Entry }> {
    const fields = cleanFields(input);
    const problems = validateFields(fields);
    if (problems.length > 0) return fail(problems[0]);
    const entry: Entry = {
        id: makeId(),
        fields,
        version: 1,
        author,
        createdAt: at,
        updatedAt: at,
        history: [{ version: 1, fields, at, by: author }],
    };
    return { ok: true, state: { ...state, entries: [...state.entries, entry] }, entry };
}

/** 이미 있는 항목을 고친 모양을 제안한다. 바뀐 것이 없거나 까닭이 없으면 올리지 않는다 */
export function submitProposal(
    state: CommunityState,
    entryId: string,
    input: Partial<EntryFields>,
    reason: string,
    author: string,
    at: number,
    makeId: () => string = newId,
): Result<{ state: CommunityState; proposal: Proposal }> {
    const entry = state.entries.find((each) => each.id === entryId);
    if (!entry) return fail("고칠 정보를 찾지 못했어요.");
    const proposed = cleanFields(input);
    const problems = validateFields(proposed);
    if (problems.length > 0) return fail(problems[0]);
    if (diffKeys(entry.fields, proposed).length === 0) return fail("바뀐 것이 없어요. 고친 칸이 있어야 해요.");
    const why = reason.replace(/\s+/g, " ").trim().slice(0, REASON_MAX);
    if (!why) return fail("왜 고치는지 한 줄을 적어 주세요.");
    const sameAgain = state.proposals.some(
        (each) =>
            each.entryId === entryId &&
            each.status === "pending" &&
            each.author === author &&
            diffKeys(each.proposed, proposed).length === 0,
    );
    if (sameAgain) return fail("같은 제안을 이미 올렸어요.");
    const proposal: Proposal = {
        id: makeId(),
        entryId,
        baseVersion: entry.version,
        base: entry.fields,
        proposed,
        reason: why,
        author,
        createdAt: at,
        votes: [],
        status: "pending",
    };
    return { ok: true, state: { ...state, proposals: [...state.proposals, proposal] }, proposal };
}

/** 이 사람이 견줄 수 있는 제안 — 진행 중이고, 자기 것이 아니고, 아직 표를 던지지 않은 것 */
export function votableFor(state: CommunityState, voter: string): Proposal[] {
    return state.proposals.filter(
        (proposal) =>
            proposal.status === "pending" &&
            proposal.author !== voter &&
            !proposal.votes.some((vote) => vote.voter === voter),
    );
}

export interface Round {
    entry: Entry;
    proposal: Proposal;
    matchup: Matchup;
}

/** 다음 대결 — 견줄 수 있는 제안 가운데 무작위로 하나를 고르고, 현재와 제안을 좌우에 무작위로 놓는다 */
export function pickRound(state: CommunityState, voter: string, rng: () => number = Math.random): Round | null {
    const candidates = votableFor(state, voter);
    if (candidates.length === 0) return null;
    const proposal = candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))];
    const entry = state.entries.find((each) => each.id === proposal.entryId);
    if (!entry) return null;
    return { entry, proposal, matchup: makeMatchup(entry.fields, proposal.proposed, rng) };
}

/** 진행 중인 제안을 규칙으로 판정한다. 통과한 제안은 항목을 바꾸고, 같은 항목의 다른 진행 중 제안은 stale 로 닫는다 */
export function settle(state: CommunityState, at: number): CommunityState {
    let entries = state.entries;
    const proposals = state.proposals.map((proposal) => ({ ...proposal }));
    for (const proposal of proposals) {
        if (proposal.status !== "pending") continue;
        const decision = judge(proposal.votes, proposal.createdAt, state.rules, at);
        if (decision === "pending") continue;
        proposal.status = decision;
        proposal.decidedAt = at;
        if (decision !== "accepted") continue;
        entries = entries.map((entry) =>
            entry.id !== proposal.entryId
                ? entry
                : {
                      ...entry,
                      fields: proposal.proposed,
                      version: entry.version + 1,
                      updatedAt: at,
                      history: [
                          ...entry.history,
                          {
                              version: entry.version + 1,
                              fields: proposal.proposed,
                              at,
                              by: proposal.author,
                              proposalId: proposal.id,
                          },
                      ],
                  },
        );
        for (const other of proposals) {
            if (other.entryId === proposal.entryId && other.status === "pending") {
                other.status = "stale";
                other.decidedAt = at;
            }
        }
    }
    return { ...state, entries, proposals };
}

/**
 * 한 제안에 표를 던진다. 자기 제안에는 던질 수 없고, 한 제안에 한 사람 한 번만 던진다.
 * `pickedSide` 는 사용자가 누른 쪽, `matchup` 은 그때 화면에 놓인 모양이다. 건너뛰면 `pickedSide` 가 없다.
 */
export function castVote(
    state: CommunityState,
    proposalId: string,
    voter: string,
    vote: { choice: "skip"; proposedSide: Side } | { choice: "pick"; pickedSide: Side; proposedSide: Side },
    at: number,
): Result<{ state: CommunityState }> {
    const proposal = state.proposals.find((each) => each.id === proposalId);
    if (!proposal) return fail("견줄 제안을 찾지 못했어요.");
    if (proposal.status !== "pending") return fail("이미 끝난 제안이에요.");
    if (proposal.author === voter) return fail("자기가 올린 제안에는 투표할 수 없어요.");
    if (proposal.votes.some((each) => each.voter === voter)) return fail("이미 투표했어요.");
    const choice: Choice =
        vote.choice === "skip" ? "skip" : choiceOf({ proposedSide: vote.proposedSide }, vote.pickedSide);
    const next: Proposal = {
        ...proposal,
        votes: [...proposal.votes, { voter, choice, proposedSide: vote.proposedSide, at }],
    };
    const proposals = state.proposals.map((each) => (each.id === proposalId ? next : each));
    return { ok: true, state: settle({ ...state, proposals }, at) };
}

/** 시험용: 다른 사람 여럿이 투표한 것처럼 표를 더한다. `lean` 쪽으로 8할이 쏠린다 */
export function simulateVotes(
    state: CommunityState,
    proposalId: string,
    lean: "proposed" | "current" | "split",
    count: number,
    at: number,
    rng: () => number = Math.random,
): CommunityState {
    let current = state;
    for (let i = 0; i < count; i += 1) {
        const proposal = current.proposals.find((each) => each.id === proposalId);
        if (!proposal || proposal.status !== "pending") break;
        const voter = `가짜 ${proposal.votes.length + 1}`;
        const proposedSide: Side = rng() < 0.5 ? "left" : "right";
        // 쏠리는 쪽이 8할, 나머지가 2할. 반반이면 절반씩
        let winner: "proposed" | "current";
        if (lean === "split") winner = rng() < 0.5 ? "proposed" : "current";
        else winner = rng() < 0.8 ? lean : lean === "proposed" ? "current" : "proposed";
        const pickedSide: Side = winner === "proposed" ? proposedSide : proposedSide === "left" ? "right" : "left";
        const result = castVote(current, proposalId, voter, { choice: "pick", pickedSide, proposedSide }, at);
        if (!result.ok) break;
        current = result.state;
    }
    return current;
}

export const withRules = (state: CommunityState, rules: VoteRules, at: number): CommunityState =>
    settle({ ...state, rules }, at);

export const withSkew = (state: CommunityState, skewDays: number, at: number): CommunityState =>
    settle({ ...state, skewDays }, at + (skewDays - state.skewDays) * DAY_MS);
