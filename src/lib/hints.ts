/*
 * 설명 문구를 얼마나 보여 줄지(#352).
 *
 * 설명을 줄여도 쓸 수 있는지를 휴대폰에서 확인하려고 만든 모드다. 값은 이 기기의 localStorage 에만 두고 기본은
 * '전체'라서, 이 모드를 한 번도 바꾸지 않은 기기의 앱은 이전과 똑같다. 바꾸는 곳은 개발자 메뉴의 시험 화면
 * (`/dev/lab/352`) 하나뿐이다.
 *
 * 설명이 아닌 것은 이 모드의 대상이 아니다 — 개인정보·AI 전송·공유·삭제 같은 고지와 경고, 오류 문구, 주소 같은 내용은
 * `Hint` 를 쓰지 않고 어떤 모드에서도 보인다. 화면 부제·구역 부제·빈 화면 안내·입력 칸 힌트 자리는 문구가 설명일 때만
 * 호출하는 쪽이 종류를 달고(`descriptionKind`·`hintKind`), 달지 않은 문구는 항상 보인다. 이 부제 자리로 경고나 주소가
 * 나가는 곳이 실제로 있어서(마이의 백업 경고, 가게 주소) 자리 전체를 숨기지 않는다.
 */

/** 설명의 종류 — 설명이 하던 일에 따라 나눈다 */
export const HINT_KINDS = {
    about: { title: "무엇인지 알려 주는 말", example: "화면 부제, 구역 부제" },
    how: { title: "조작·입력 방법", example: "입력 칸 아래 힌트" },
    empty: { title: "빈 화면 안내", example: "물건이 없을 때의 설명 문장" },
} as const;

export type HintKind = keyof typeof HINT_KINDS;

export const HINT_MODES = {
    full: { title: "전체", description: "지금 앱과 같아요. 모든 설명이 보여요.", shown: ["about", "how", "empty"] },
    minimal: { title: "최소", description: "조작·입력 방법만 남기고 나머지 설명을 숨겨요.", shown: ["how"] },
    off: { title: "끄기", description: "설명을 모두 숨겨요. 제목과 버튼 이름만 남아요.", shown: [] },
} as const satisfies Record<string, { title: string; description: string; shown: readonly HintKind[] }>;

export type HintMode = keyof typeof HINT_MODES;

export const HINT_MODE_ORDER: readonly HintMode[] = ["full", "minimal", "off"];

export const DEFAULT_HINT_MODE: HintMode = "full";

export const HINT_MODE_KEY = "nemo:hint-mode";
const CHANGE_EVENT = "nemo:hint-mode-change";

export function isHintVisible(kind: HintKind, mode: HintMode): boolean {
    return (HINT_MODES[mode].shown as readonly HintKind[]).includes(kind);
}

/** 기기에 적힌 값이 알려진 모드가 아니면 '전체'로 본다 */
export function parseHintMode(value: unknown): HintMode {
    // `in` 은 쓰지 않는다 — "toString" 같은 객체의 기본 이름이 모드로 통과한다
    return typeof value === "string" && (HINT_MODE_ORDER as readonly string[]).includes(value)
        ? (value as HintMode)
        : DEFAULT_HINT_MODE;
}

export function readHintMode(): HintMode {
    try {
        return parseHintMode(window.localStorage.getItem(HINT_MODE_KEY));
    } catch {
        // 저장소를 못 쓰면(사생활 보호 모드 등) 바꾼 적이 없는 것과 같다
        return DEFAULT_HINT_MODE;
    }
}

/** 모드를 이 기기에 적고 열려 있는 화면에 알린다. 저장소를 쓸 수 없으면 false */
export function writeHintMode(mode: HintMode): boolean {
    try {
        if (mode === DEFAULT_HINT_MODE) window.localStorage.removeItem(HINT_MODE_KEY);
        else window.localStorage.setItem(HINT_MODE_KEY, mode);
    } catch {
        return false;
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
}

/** 모드가 바뀌면(이 화면에서든 다른 탭에서든) 알려 준다. 해제 함수를 돌려준다 */
export function subscribeHintMode(listener: () => void): () => void {
    const onStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === HINT_MODE_KEY) listener();
    };
    window.addEventListener(CHANGE_EVENT, listener);
    window.addEventListener("storage", onStorage);
    return () => {
        window.removeEventListener(CHANGE_EVENT, listener);
        window.removeEventListener("storage", onStorage);
    };
}
