/*
 * 크레딧을 보일 자리 시험(#572)의 모의 값과 문구. 시험 화면과 함께 지운다(docs/experiments.md E5).
 *
 * 진짜 크레딧은 서버가 갖고 있고, 앱은 서버가 준 숫자를 보이기만 한다(결정 기록 0006). 여기 숫자는 이 화면 안에서만 살고
 * 어디에도 저장하지 않는다 — 새로 고치면 처음으로 돌아간다.
 * 값은 2026-12-16에 정한 시험용 값이다: 가챠 하나를 기록하면 1, 네모 도감을 한 번 뽑는 데 2, 하루에 받는 것은 10까지.
 *
 * 2026-12-26 사용자가 #572의 추천대로 하기로 했다.
 * - 잔액은 마이 프로필 카드 한 곳에만 둔다. 포인트는 두지 않는다. 누르면 크레딧 화면(내역과 네모 도감 입구).
 * - 받는 순간은 그 자리에서 작게 알린다. 오늘 한도에 닿으면 아무것도 뜨지 않는다. 한도까지 얼마나 남았는지는 보이지 않는다.
 * - 쓰는 곳(네모 도감 뽑기 화면) 맨 위에 남은 크레딧과 한 번 뽑는 값을 둔다. 모자라면 단추를 끄고 까닭만 말한다.
 * - 홈과 하단 메뉴에는 숫자를 두지 않는다. 로그인하지 않은 사람에게는 어디에도 보이지 않고, 로그인 권유도 하지 않는다.
 */

export const EARN_PER_ITEM = 1;
export const PULL_COST = 2;
export const DAILY_CAP = 10;

/** 시험에서 골라 보는 잔액 */
export const BALANCE_PRESETS = [0, 7, 128] as const;

export interface HistoryEntry {
    id: number;
    /** 무엇으로 받았거나 썼는지 */
    label: string;
    /** 받은 것은 +, 쓴 것은 − */
    delta: number;
    /** 언제 — 시험이라 글자로만 둔다 */
    when: string;
}

export interface CreditState {
    loggedIn: boolean;
    balance: number;
    /** 오늘 받은 크레딧. 화면에는 보이지 않고 한도를 셀 때만 쓴다 */
    todayEarned: number;
    /** 새 것이 위 */
    history: HistoryEntry[];
}

/** 화면에 나오는 글. 재촉하는 말이 섞이지 않았는지 테스트가 본다 */
export const COPY = {
    profileRow: "크레딧",
    creditScreenTitle: "크레딧",
    balanceLabel: "쓸 수 있는 크레딧",
    dexEntrance: "네모 도감 뽑기",
    dexEntranceHint: `한 번에 ${PULL_COST}크레딧`,
    historyTitle: "받은 것·쓴 것",
    historyEmpty: "아직 받거나 쓴 크레딧이 없어요.",
    rulesTitle: "크레딧을 받는 때",
    rules: `가챠를 하나 기록하면 ${EARN_PER_ITEM}크레딧을 받아요. 하루에 ${DAILY_CAP}크레딧까지예요.`,
    pullBalance: "남은 크레딧",
    pullCost: "한 번 뽑기",
    pullButton: "뽑기",
    pullBlocked: `한 번 뽑으려면 크레딧 ${PULL_COST}개가 있어야 해요.`,
} as const;

/** 가챠를 `items`개 기록했을 때 받는 크레딧. 오늘 한도를 넘지 않고, 로그인하지 않았으면 0이다 */
export function grantFor(state: Pick<CreditState, "loggedIn" | "todayEarned">, items: number): number {
    if (!state.loggedIn || items <= 0) return 0;
    const room = Math.max(0, DAILY_CAP - state.todayEarned);
    return Math.min(items * EARN_PER_ITEM, room);
}

/** 저장 뒤 반응 카드에 붙는 한 줄. 받은 것이 없으면(오늘 다 받았거나 로그인하지 않음) 줄째 없다 */
export function earnLine(granted: number): string | null {
    return granted > 0 ? `크레딧 ${granted}개를 받았어요` : null;
}

/** 프로필 카드에 보일 잔액. 로그인하지 않았으면 null — 크레딧 줄을 두지 않는다 */
export function profileBalance(state: Pick<CreditState, "loggedIn" | "balance">): number | null {
    return state.loggedIn ? state.balance : null;
}

export type PullGate = { ok: true } | { ok: false; reason: string };

/** 뽑기 단추를 누를 수 있는가. 모자라면 까닭만 말하고, 어떻게 더 받는지는 말하지 않는다 */
export function pullGate(balance: number): PullGate {
    return balance >= PULL_COST ? { ok: true } : { ok: false, reason: COPY.pullBlocked };
}

/** 가챠를 `items`개 기록한 셈 친다. 받은 만큼 잔액과 내역이 바뀐다 */
export function earn(
    state: CreditState,
    items: number,
    label: string,
    nextId: number,
): { state: CreditState; granted: number } {
    const granted = grantFor(state, items);
    if (granted === 0) return { state, granted };
    return {
        granted,
        state: {
            ...state,
            balance: state.balance + granted,
            todayEarned: state.todayEarned + granted,
            history: [{ id: nextId, label, delta: granted, when: "방금" }, ...state.history],
        },
    };
}

/** 네모 도감을 한 번 뽑는다. 모자라면 null */
export function pull(state: CreditState, nextId: number): CreditState | null {
    if (!state.loggedIn || !pullGate(state.balance).ok) return null;
    return {
        ...state,
        balance: state.balance - PULL_COST,
        history: [{ id: nextId, label: "네모 도감 뽑기", delta: -PULL_COST, when: "방금" }, ...state.history],
    };
}

/** 고른 잔액에 맞춘 견본 내역. 합이 잔액과 맞지는 않는다 — 모양을 보는 용도다 */
export function sampleHistory(balance: number): HistoryEntry[] {
    if (balance === 0) return [];
    const rows: Omit<HistoryEntry, "id">[] = [
        { label: "인형 키링 기록", delta: 1, when: "오늘" },
        { label: "캔뱃지 기록", delta: 1, when: "오늘" },
        { label: "네모 도감 뽑기", delta: -PULL_COST, when: "어제" },
        { label: "미니 피규어 기록", delta: 1, when: "어제" },
        { label: "아크릴 스탠드 기록", delta: 1, when: "12월 23일" },
    ];
    const many: Omit<HistoryEntry, "id">[] =
        balance > 100
            ? [
                  { label: "네모 도감 뽑기", delta: -PULL_COST, when: "12월 21일" },
                  { label: "가챠 5개 기록", delta: 5, when: "12월 20일" },
                  { label: "가챠 10개 기록", delta: 10, when: "12월 18일" },
              ]
            : [];
    return [...rows, ...many].map((row, index) => ({ ...row, id: -(index + 1) }));
}

/** 처음 모습 — 로그인하고 잔액 7 */
export function initialState(balance: number = BALANCE_PRESETS[1], loggedIn = true): CreditState {
    return { loggedIn, balance, todayEarned: 0, history: sampleHistory(balance) };
}

/** 내역 한 줄의 숫자. 받은 것은 +1, 쓴 것은 −2 (빼기 기호는 읽기 쉬운 '−') */
export function deltaText(delta: number): string {
    return delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`;
}
