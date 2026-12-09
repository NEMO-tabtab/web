/*
 * 가격 입력 칸(#397) — 쓰는 동안 3자리마다 쉼표가 저절로 들어가게 한다.
 *
 * 칸에 보이는 글자("12,000")와 저장하는 값("12000")이 다르다. 저장·검색·백업의 값은 늘 숫자만이다.
 * 화면과 떼어 둔 순수 함수라 테스트로 확인한다(priceInput.test.ts).
 */

/** 가격은 9자리까지 — 10억 미만. 이보다 길면 입력되지 않는다 */
export const PRICE_MAX_DIGITS = 9;

/** 9자리를 넘겨 적으려 할 때 알리는 말 */
export const PRICE_TOO_LONG = "가격은 9자리(10억 미만)까지 적을 수 있어요.";

/**
 * 입력한 글자에서 금액의 숫자를 뽑는다. `raw` 는 앞의 0을 정리하기 전, `digits` 는 정리한 뒤다.
 * 쉼표·공백·'₩'·'원'은 버리고, 앞의 0은 정리한다("007" → "7", "000" → "0").
 * 붙여 넣은 "12,000.00"처럼 소수점 아래 한두 자리가 붙은 글자는 그 부분을 자른다 — 원 단위라 소수는 없고,
 * 그대로 숫자만 모으면 100배가 된다. 소수점 뒤가 세 자리면("1.234") 천 단위 점으로 보고 점만 버린다.
 */
function parsePrice(text: string): { raw: string; digits: string } {
    const decimal = /^([^.]*)\.(\d{1,2})[^\d.]*$/.exec(text.trim());
    const raw = (decimal ? decimal[1] : text).replace(/\D/g, "");
    return { raw, digits: raw.replace(/^0+(?=\d)/, "") };
}

/** 입력한 글자에서 금액의 숫자만 뽑는다. 앞의 0은 정리한다 */
export function priceDigits(text: string): string {
    return parsePrice(text).digits;
}

/** 숫자만 든 글자에 3자리마다 쉼표를 넣는다. "1234567" → "1,234,567" */
export function groupDigits(digits: string): string {
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** 칸에 보일 글자 — 저장된 값(숫자만 든 글자)에서 만든다. 숫자가 아닌 것이 섞여 있어도 숫자만 쓴다 */
export function priceDisplay(value: string): string {
    return groupDigits(priceDigits(value));
}

/** `text` 의 앞쪽 `count` 글자 안에 숫자가 몇 개 있는지 */
function digitsBefore(text: string, count: number): number {
    return text.slice(0, count).replace(/\D/g, "").length;
}

/** 보일 글자에서 `left` 번째 숫자 바로 뒤의 자리(글자 위치). 0 이면 맨 앞 */
function caretAfterDigits(display: string, left: number): number {
    if (left <= 0) return 0;
    let seen = 0;
    for (let index = 0; index < display.length; index += 1) {
        if (/\d/.test(display[index])) {
            seen += 1;
            if (seen === left) return index + 1;
        }
    }
    return display.length;
}

export interface PriceEdit {
    /** 저장할 값 — 숫자만. 비었으면 "" */
    digits: string;
    /** 칸에 보일 글자 — 쉼표가 들어 있다 */
    display: string;
    /** 보일 글자 안에서 커서가 놓일 자리 */
    caret: number;
    /** 9자리를 넘어 입력을 받지 않았다. 그때 `digits` 는 고치기 전의 값이다 */
    rejected: boolean;
}

/**
 * 칸의 글자가 바뀌었을 때 새 값·보일 글자·커서 자리를 구한다.
 * 커서는 "왼쪽에 숫자가 몇 개 있는가"로 옮긴다 — 가운데를 고치거나 붙여 넣거나 지워도 쉼표가 끼어들며 커서가 튀지 않는다.
 *
 * @param typed 고친 직후 칸에 들어 있는 글자(쉼표 포함)
 * @param caret 고친 직후의 커서 자리
 * @param previous 고치기 전에 저장돼 있던 값(숫자만)
 */
export function editPrice(typed: string, caret: number, previous: string): PriceEdit {
    const before = priceDigits(previous);
    const { raw, digits } = parsePrice(typed);

    if (digits.length > PRICE_MAX_DIGITS) {
        const display = groupDigits(before);
        // 글자가 늘어난 만큼 되돌리면 고치기 전의 커서 자리다
        const back = caret - (typed.length - display.length);
        return { digits: before, display, caret: Math.max(0, Math.min(display.length, back)), rejected: true };
    }

    const display = groupDigits(digits);
    // 앞의 0을 정리하면서 왼쪽 숫자가 줄었으면 그만큼 뺀다
    const stripped = raw.length - digits.length;
    const left = Math.max(0, Math.min(digits.length, digitsBefore(typed, caret) - stripped));

    return { digits, display, caret: caretAfterDigits(display, left), rejected: false };
}
