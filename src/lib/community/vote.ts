/**
 * 고치기 제안을 견주는 규칙(#503) — 이상형 월드컵 방식.
 *
 * 현재 정보와 고치기 제안을 좌우에 무작위로 놓고, 어느 쪽이 현재인지 알려 주지 않은 채 더 나은 쪽을 고르게 한다.
 * 제안이 보인 쪽(`proposedSide`)은 표에 함께 적어 둔다 — 한쪽으로 쏠리는 일이 있는지 나중에 볼 수 있다.
 *
 * 판정은 #303 의 초안을 따른다: 정해진 기간 안에 최소 인원과 비율을 모두 채우면 정해지고, 채우지 못하면 운영진이 본다.
 */

import { diffKeys, type EntryFields, type FieldKey } from "./entry";

export const DAY_MS = 86_400_000;

export interface VoteRules {
    /** 변경·현재에 던진 표의 합이 이 이상이어야 정해진다(건너뛴 표는 세지 않는다) */
    minVotes: number;
    /** 한쪽이 이 비율 이상이면 그쪽이 이긴다. 0.5 보다 커야 한쪽만 이길 수 있다 */
    passRatio: number;
    /** 이 날수 안에 못 정하면 운영진이 본다 */
    days: number;
}

/** #303 의 초안값 — 5일 안에 5표 이상, 60% 이상 */
export const DEFAULT_RULES: VoteRules = { minVotes: 5, passRatio: 0.6, days: 5 };

export function normalizeRules(input: Partial<VoteRules>): VoteRules {
    const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
    return {
        minVotes: Math.round(clamp(input.minVotes ?? DEFAULT_RULES.minVotes, 1, 99)),
        passRatio: Math.round(clamp(input.passRatio ?? DEFAULT_RULES.passRatio, 0.51, 1) * 100) / 100,
        days: Math.round(clamp(input.days ?? DEFAULT_RULES.days, 1, 30)),
    };
}

/** 규칙을 한 줄로 — "5일 안에 5표 이상, 한쪽이 60% 이상이면 정해져요" */
export function describeRules(rules: VoteRules): string {
    return `${rules.days}일 안에 ${rules.minVotes}표 이상, 한쪽이 ${Math.round(rules.passRatio * 100)}% 이상이면 정해져요. 못 채우면 운영진이 봐요.`;
}

/** proposed = 변경 신청이 낫다, current = 현재가 낫다, skip = 잘 모르겠다 */
export type Choice = "proposed" | "current" | "skip";
export type Side = "left" | "right";

export interface Vote {
    voter: string;
    choice: Choice;
    /** 그 표를 던질 때 변경 신청이 보인 쪽 */
    proposedSide: Side;
    at: number;
}

export type Decision = "pending" | "accepted" | "rejected" | "escalated";

export interface Tally {
    proposed: number;
    current: number;
    skipped: number;
    /** 변경과 현재에 던진 표의 합 — 건너뛴 표는 세지 않는다 */
    counted: number;
}

export function tally(votes: readonly Vote[]): Tally {
    const proposed = votes.filter((vote) => vote.choice === "proposed").length;
    const current = votes.filter((vote) => vote.choice === "current").length;
    return { proposed, current, skipped: votes.length - proposed - current, counted: proposed + current };
}

/**
 * 표를 보고 정한다.
 * - accepted: 표가 충분하고 변경 쪽이 비율 이상 → 현재 정보를 제안으로 바꾼다
 * - rejected: 표가 충분하고 현재 쪽이 비율 이상 → 제안을 물린다
 * - escalated: 기간이 끝났는데 어느 쪽도 못 채웠다(표가 모자라거나 비슷하다) → 운영진이 본다
 * - pending: 아직 기간이 남았다
 */
export function judge(votes: readonly Vote[], createdAt: number, rules: VoteRules, now: number): Decision {
    const { proposed, counted } = tally(votes);
    if (counted >= rules.minVotes) {
        const ratio = proposed / counted;
        if (ratio >= rules.passRatio) return "accepted";
        if (1 - ratio >= rules.passRatio) return "rejected";
    }
    return now >= createdAt + rules.days * DAY_MS ? "escalated" : "pending";
}

export interface Matchup {
    left: EntryFields;
    right: EntryFields;
    /** 변경 신청이 놓인 쪽. 고르기 전에는 화면에 알리지 않는다 */
    proposedSide: Side;
    /** 두 모양에서 다른 칸 */
    changed: FieldKey[];
}

/** 현재와 제안을 좌우에 무작위로 놓는다. `rng` 는 0 이상 1 미만(시험에서 바꿔 끼운다) */
export function makeMatchup(current: EntryFields, proposed: EntryFields, rng: () => number = Math.random): Matchup {
    const proposedSide: Side = rng() < 0.5 ? "left" : "right";
    return {
        left: proposedSide === "left" ? proposed : current,
        right: proposedSide === "left" ? current : proposed,
        proposedSide,
        changed: diffKeys(current, proposed),
    };
}

/** 사용자가 누른 쪽이 변경인가 현재인가 */
export const choiceOf = (matchup: Pick<Matchup, "proposedSide">, picked: Side): "proposed" | "current" =>
    picked === matchup.proposedSide ? "proposed" : "current";
