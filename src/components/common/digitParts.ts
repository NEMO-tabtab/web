/*
 * 숫자를 자릿수 칸에 맞춰 그리기 위해 글자를 나눈다(#389). 칸을 만드는 부품은 Digits.tsx, 칸의 폭은 globals.css 의 `.font-display .digit` 이다.
 */

export interface DigitPart {
    /** 숫자 한 자리, 아니면 숫자 사이사이의 글자 덩어리(쉼표·소수점·단위) */
    text: string;
    /** 숫자 한 자리면 true — 같은 폭의 칸에 넣는다 */
    cell: boolean;
}

const DIGIT = /[0-9]/;

/**
 * 글자를 숫자 한 자리씩과 그 사이의 글자 덩어리로 나눈다. 숫자가 하나도 없으면 null — 나눌 것이 없다.
 * "1,234원" → 1 · "," · 2 · 3 · 4 · "원"
 */
export function splitDigits(text: string): DigitPart[] | null {
    if (!DIGIT.test(text)) return null;

    const parts: DigitPart[] = [];
    for (const char of text) {
        if (DIGIT.test(char)) {
            parts.push({ text: char, cell: true });
        } else if (parts.length > 0 && !parts[parts.length - 1].cell) {
            parts[parts.length - 1].text += char;
        } else {
            parts.push({ text: char, cell: false });
        }
    }
    return parts;
}
