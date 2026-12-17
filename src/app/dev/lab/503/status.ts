import type { ProposalStatus } from "@/lib/community/registry";

/** 제안의 상태를 사용자에게 보이는 말로 */
export const STATUS_TEXT: Record<ProposalStatus, string> = {
    pending: "진행 중",
    accepted: "통과 — 현재 정보가 바뀌었어요",
    rejected: "반려 — 현재 정보를 지켰어요",
    escalated: "기간이 끝나 운영진 심사로 넘어갔어요",
    stale: "다른 제안이 먼저 통과해서 닫혔어요",
};

/** 날짜만 — "12월 15일" */
export const dayText = (at: number) => new Date(at).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
