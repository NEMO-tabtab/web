/*
 * 처음 쓰는 사람을 위한 사용법 안내의 목록(#562). 시험 화면의 소개 카드와 그 자리 안내는 모두 이 파일 하나에서 나온다.
 *
 * 앱에 붙일 때도 이 모양을 그대로 옮긴다.
 * - 안내 문구와 가리키는 자리를 한 곳에 모은다. 흐름을 바꾼 PR은 이 파일만 고치면 된다.
 * - 가리키는 자리에는 이름표(`data-tutorial="…"`)를 붙인다. 앱에서는 이름표가 화면에서 사라지면 테스트가 실패하게 한다.
 * - 단계마다 처음 생기거나 바뀐 판(`since`)을 적는다. 이미 본 사람에게는 그 뒤에 바뀐 것만 다시 보여 준다.
 *
 * 문구는 방법만 알려 주고 재촉하지 않는다(결정 기록 0013, 0008의 "하지 않는 말"). 이 저장소는 공개된다.
 */

/** 안내의 판. 흐름이 바뀌어 안내를 고치면 올리고, 고친 단계의 `since`를 이 값으로 바꾼다 */
export const TUTORIAL_VERSION = 2;

/** 소개 카드는 이 수를 넘기지 않는다 — 길면 건너뛰게 된다 */
export const INTRO_LIMIT = 3;

/** 소개 카드의 판. 소개를 고치면 올린다 */
export const INTRO_SINCE = 1;

export type IntroArt = "wave" | "snap" | "wait";

export interface IntroCard {
    id: string;
    title: string;
    text: string;
    art: IntroArt;
}

export const INTRO_CARDS: readonly IntroCard[] = [
    {
        id: "what",
        title: "모은 굿즈를 사진으로 기록해요",
        text: "가챠에서 뽑은 것, 사 모은 굿즈를 사진 한 장으로 남겨요.",
        art: "wave",
    },
    {
        id: "photo",
        title: "사진을 찍으면 기록돼요",
        text: "앨범에서 여러 장을 한 번에 골라도 돼요. 이름은 나중에 적어도 괜찮아요.",
        art: "snap",
    },
    {
        id: "later",
        title: "다 적지 못해도 괜찮아요",
        text: "넣어 둔 사진은 등록 대기에 남아요. 생각날 때 이어서 기록해요.",
        art: "wait",
    },
];

/** 안내가 나오는 화면 */
export type TutorialScreen = "quick" | "home";

/** 안내를 부르는 순간 — 그 기능을 처음 쓰는 때 */
export type StepTrigger =
    /** 빠른 등록을 처음 열 때 */
    | "open-quick"
    /** 사진이 처음 들어왔을 때 */
    | "first-photo"
    /** 사진이 처음 두 장 이상이 됐을 때 */
    | "two-photos"
    /** 한 장에서 물건이 처음 여럿 보였을 때 */
    | "goods-found"
    /** 넣은 사진을 두고 빠른 등록을 처음 나갔을 때 */
    | "left-with-photos";

export type StepId = "album" | "name-later" | "together" | "split" | "inbox";

export interface TutorialStep {
    id: StepId;
    screen: TutorialScreen;
    trigger: StepTrigger;
    /** 가리키는 자리의 이름표. 화면에서는 `data-tutorial` 값이다 */
    anchor: string;
    title: string;
    text: string;
    /** 견본으로 연습할 때 보이는 말 — 무엇을 누르면 되는지 */
    practice: string;
    /** 연습에서 '다음'만 누르면 넘어가는가(따로 할 일이 없는 단계) */
    practiceNextOnly: boolean;
    /** 연습에서 이 단계로 가려면 다른 화면에서 먼저 눌러야 하는 곳 — 그 화면에서는 이곳을 가리킨다 */
    practiceFrom?: { screen: TutorialScreen; anchor: string };
    /** 이 단계가 처음 생기거나 마지막으로 바뀐 판 */
    since: number;
}

/**
 * 여러 개를 한 번에 등록하는 다섯 가지(#562에서 사용자가 꼭 넣자고 한 것). 위에서부터 나오는 순서다.
 * 시험 화면은 '나눠 담기'를 판 2에서 바뀐 것으로 둔다 — 판 1을 본 사람이 이것만 다시 보는지 보려는 가정이다.
 */
export const TUTORIAL_STEPS: readonly TutorialStep[] = [
    {
        id: "album",
        screen: "quick",
        trigger: "open-quick",
        anchor: "quick-pick-album",
        title: "여러 장을 한 번에",
        text: "앨범에서 사진을 여러 장 골라도 돼요. 30장까지 담아 둘 수 있어요.",
        practice: "'앨범에서 고르기'를 누르고 견본 사진을 두 장 이상 골라요.",
        practiceNextOnly: false,
        since: 1,
    },
    {
        id: "name-later",
        screen: "quick",
        trigger: "first-photo",
        anchor: "quick-first-name",
        title: "이름은 나중에",
        text: "이름 칸은 비워 둬도 기록돼요. 생각날 때 적어요.",
        practice: "이름 칸은 비워 둔 채로 넘어가도 돼요.",
        practiceNextOnly: true,
        since: 1,
    },
    {
        id: "together",
        screen: "quick",
        trigger: "two-photos",
        anchor: "quick-together",
        title: "같은 것은 한 번만",
        text: "시리즈·값·구매처는 여기에 한 번 적으면 모든 물건에 들어가요.",
        practice: "'모든 물건에 같이 넣기'에 시리즈 이름을 아무거나 적어 봐요. 비워 두고 넘어가도 돼요.",
        practiceNextOnly: true,
        since: 1,
    },
    {
        id: "split",
        screen: "quick",
        trigger: "goods-found",
        anchor: "quick-split",
        title: "한 장에 여러 개면 나눠 담기",
        text: "한 사진에 물건이 여럿 찍혔으면 물건마다 따로 담을 수 있어요.",
        practice: "물건이 세 개 찍힌 사진에서 '골라서 나누기'를 눌러요.",
        practiceNextOnly: false,
        since: 2,
    },
    {
        id: "inbox",
        screen: "home",
        trigger: "left-with-photos",
        anchor: "home-waiting",
        title: "넣은 사진은 남아 있어요",
        text: "기록하지 않고 나가도 사진은 등록 대기에 남아요. 여기서 이어서 기록해요.",
        practice: "뒤로 가기를 눌러 화면을 나가 봐요. 넣은 사진이 어디에 남는지 보여요.",
        practiceNextOnly: false,
        practiceFrom: { screen: "quick", anchor: "quick-back" },
        since: 1,
    },
];

/**
 * 이 기기가 본 것. 단계마다 '본 때의 판'을 적는다 — 그 뒤에 단계가 바뀌면 다시 보여 주려고.
 * `off`는 사용자가 안내를 모두 끈 것이다(다시 보기로 다시 켠다).
 */
export interface SeenState {
    intro: number;
    steps: Partial<Record<StepId, number>>;
    off: boolean;
}

export const EMPTY_SEEN: SeenState = { intro: 0, steps: {}, off: false };

/** 소개를 보여 줄 때인가 — 본 적이 없거나, 본 뒤에 소개가 바뀌었을 때 */
export function needsIntro(seen: SeenState, introSince: number = INTRO_SINCE): boolean {
    return seen.intro < introSince;
}

/** 이 단계를 보여 줄 때인가 — 꺼 두지 않았고, 본 적이 없거나 본 뒤에 바뀌었을 때 */
export function isDue(seen: SeenState, step: Pick<TutorialStep, "id" | "since">): boolean {
    if (seen.off) return false;
    return (seen.steps[step.id] ?? 0) < step.since;
}

/** 이 순간에 보여 줄 단계들(목록 순서대로) */
export function dueFor(
    seen: SeenState,
    trigger: StepTrigger,
    steps: readonly TutorialStep[] = TUTORIAL_STEPS,
): TutorialStep[] {
    return steps.filter((step) => step.trigger === trigger && isDue(seen, step));
}

/** 아직 보지 않았거나 다시 볼 단계들 — 돌아온 사람에게 무엇이 남았는지 */
export function pendingSteps(seen: SeenState, steps: readonly TutorialStep[] = TUTORIAL_STEPS): TutorialStep[] {
    return steps.filter((step) => isDue(seen, step));
}

/** 지난번에 본 판 뒤에 바뀐 단계들 */
export function changedSince(fromVersion: number, steps: readonly TutorialStep[] = TUTORIAL_STEPS): TutorialStep[] {
    return steps.filter((step) => step.since > fromVersion);
}

export function markStepSeen(seen: SeenState, id: StepId, version: number = TUTORIAL_VERSION): SeenState {
    return { ...seen, steps: { ...seen.steps, [id]: version } };
}

export function markIntroSeen(seen: SeenState, version: number = INTRO_SINCE): SeenState {
    return { ...seen, intro: version };
}

/** 안내를 모두 끈다. 본 기록은 남긴다 */
export function turnOff(seen: SeenState): SeenState {
    return { ...seen, off: true };
}

/**
 * 판 `version`까지를 모두 본 사람 — 시험 화면에서 '돌아온 사람'을 흉내 낼 때 쓴다.
 * 그 판 뒤에 생기거나 바뀐 단계는 본 것으로 적지 않는다.
 */
export function seenUpTo(version: number, steps: readonly TutorialStep[] = TUTORIAL_STEPS): SeenState {
    const seen: SeenState = { intro: Math.min(version, INTRO_SINCE), steps: {}, off: false };
    for (const step of steps) {
        if (step.since <= version) seen.steps[step.id] = version;
    }
    return seen;
}

const STEP_IDS = new Set<string>(TUTORIAL_STEPS.map((step) => step.id));

/** 기기에 적어 둔 값을 읽는다. 모양이 틀리면 처음 쓰는 사람으로 본다 */
export function parseSeen(value: unknown): SeenState {
    if (!value || typeof value !== "object") return EMPTY_SEEN;
    const raw = value as Record<string, unknown>;
    const intro = typeof raw.intro === "number" && Number.isFinite(raw.intro) ? raw.intro : 0;
    const steps: SeenState["steps"] = {};
    if (raw.steps && typeof raw.steps === "object") {
        for (const [id, at] of Object.entries(raw.steps as Record<string, unknown>)) {
            if (STEP_IDS.has(id) && typeof at === "number" && Number.isFinite(at)) steps[id as StepId] = at;
        }
    }
    return { intro, steps, off: raw.off === true };
}
