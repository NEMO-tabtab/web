/* 견주는 글꼴의 이름과 설명. 'now' 는 지금 앱의 글꼴(개구)이다. */

export const CANDIDATES = [
    {
        id: "mix",
        chip: "섞기",
        name: "섞기 — 제목은 개구, 나머지는 나눔스퀘어라운드",
        note: "제목의 손글씨 분위기는 남기고, 작은 글자·금액·설명은 둥근 고딕으로 읽어요.",
    },
    {
        id: "round",
        chip: "나눔스퀘어라운드",
        name: "나눔스퀘어라운드",
        note: "모서리가 둥근 고딕. 부드럽고 또렷해요. 손글씨 느낌은 없어져요.",
    },
    {
        id: "gowun",
        chip: "고운돋움",
        name: "고운돋움",
        note: "붓 끝이 살짝 남은 고딕. 따뜻하지만 굵은 글씨가 따로 없어 굵게 쓴 곳이 덜 또렷해요.",
    },
    {
        id: "pretendard",
        chip: "Pretendard",
        name: "Pretendard",
        note: "요즘 앱에 많이 쓰는 고딕. 가장 단정하지만 앱의 개성은 가장 옅어져요.",
    },
] as const;

export type CandidateId = (typeof CANDIDATES)[number]["id"];
export type FontId = "now" | CandidateId;

export const FONT_IDS: readonly FontId[] = ["now", ...CANDIDATES.map((candidate) => candidate.id)];

export function isFontId(value: string | null): value is FontId {
    return value !== null && (FONT_IDS as readonly string[]).includes(value);
}

export function findCandidate(id: CandidateId) {
    return CANDIDATES.find((candidate) => candidate.id === id) ?? CANDIDATES[0];
}
