/**
 * 시험용 저장(#503) — 이 기기의 `localStorage` 에 시험용 이름으로만 담는다. 사용자의 기록 저장소(`@/lib/db`)는 건드리지 않는다
 * (docs/experiments.md E4). 서버를 붙이면 이 파일은 필요 없다.
 */

import { cleanFields } from "./entry";
import { emptyState, type CommunityState, type Entry, type Proposal, type Revision } from "./registry";
import { normalizeRules, type Vote } from "./vote";

export const STORAGE_KEY = "nemo-lab:community:v1";
const VERSION = 1;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const text = (value: unknown) => (typeof value === "string" ? value : "");
const num = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);

function healRevision(value: unknown): Revision | null {
    if (!isObject(value)) return null;
    return {
        version: num(value.version, 1),
        fields: cleanFields(isObject(value.fields) ? value.fields : {}),
        at: num(value.at),
        by: text(value.by),
        ...(typeof value.proposalId === "string" && { proposalId: value.proposalId }),
    };
}

function healEntry(value: unknown): Entry | null {
    if (!isObject(value) || !text(value.id)) return null;
    const fields = cleanFields(isObject(value.fields) ? value.fields : {});
    if (!fields.name) return null;
    const history = (Array.isArray(value.history) ? value.history : [])
        .map(healRevision)
        .filter((each): each is Revision => each !== null);
    return {
        id: text(value.id),
        fields,
        version: num(value.version, 1),
        author: text(value.author),
        createdAt: num(value.createdAt),
        updatedAt: num(value.updatedAt),
        history,
    };
}

function healVote(value: unknown): Vote | null {
    if (!isObject(value)) return null;
    const choice = value.choice;
    const side = value.proposedSide;
    if (choice !== "proposed" && choice !== "current" && choice !== "skip") return null;
    if (side !== "left" && side !== "right") return null;
    return { voter: text(value.voter), choice, proposedSide: side, at: num(value.at) };
}

const STATUSES = ["pending", "accepted", "rejected", "escalated", "stale"] as const;

function healProposal(value: unknown): Proposal | null {
    if (!isObject(value) || !text(value.id) || !text(value.entryId)) return null;
    const status = STATUSES.find((each) => each === value.status);
    if (!status) return null;
    return {
        id: text(value.id),
        entryId: text(value.entryId),
        baseVersion: num(value.baseVersion, 1),
        base: cleanFields(isObject(value.base) ? value.base : {}),
        proposed: cleanFields(isObject(value.proposed) ? value.proposed : {}),
        reason: text(value.reason),
        author: text(value.author),
        createdAt: num(value.createdAt),
        votes: (Array.isArray(value.votes) ? value.votes : [])
            .map(healVote)
            .filter((each): each is Vote => each !== null),
        status,
        ...(typeof value.decidedAt === "number" && { decidedAt: value.decidedAt }),
    };
}

/** 저장된 글을 읽는다. 모양이 틀리면 null — 시험이 처음 예시로 다시 시작한다 */
export function loadState(storage: Pick<Storage, "getItem">): CommunityState | null {
    try {
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const saved: unknown = JSON.parse(raw);
        if (!isObject(saved) || saved.version !== VERSION || !isObject(saved.state)) return null;
        const state = saved.state;
        if (!Array.isArray(state.entries) || !Array.isArray(state.proposals)) return null;
        const entries = state.entries.map(healEntry).filter((each): each is Entry => each !== null);
        const known = new Set(entries.map((entry) => entry.id));
        return {
            ...emptyState(),
            entries,
            // 항목이 없어진 제안은 버린다
            proposals: state.proposals
                .map(healProposal)
                .filter((each): each is Proposal => each !== null && known.has(each.entryId)),
            rules: normalizeRules(isObject(state.rules) ? state.rules : {}),
            skewDays: Math.max(0, Math.round(num(state.skewDays))),
        };
    } catch {
        return null;
    }
}

/** 담는다. 저장소를 쓸 수 없으면(사생활 보호 모드 등) false */
export function saveState(storage: Pick<Storage, "setItem">, state: CommunityState): boolean {
    try {
        storage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, state }));
        return true;
    } catch {
        return false;
    }
}

export function clearState(storage: Pick<Storage, "removeItem">): void {
    try {
        storage.removeItem(STORAGE_KEY);
    } catch {
        // 저장소를 못 쓰면 지울 것도 없다
    }
}
