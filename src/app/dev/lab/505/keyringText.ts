/*
 * 키링 판에 새기는 글의 줄 나누기와 글자 크기(#505). 화면 부품(KeyringArt)과 따로 두어 시험할 수 있게 한다.
 */

/** 판에 새길 글을 줄로 나눈다 — 네 글자 이상은 두 글자씩 두 줄로 */
export function labelLines(label: string): string[] {
    const chars = [...label];
    if (chars.length <= 3) return [label];
    const half = Math.ceil(chars.length / 2);
    return [chars.slice(0, half).join(""), chars.slice(half).join("")];
}

/** 줄 수와 글자 수에 따른 글자 크기(그림 칸 100 기준) */
export function labelFontSize(lines: readonly string[]): number {
    const longest = Math.max(...lines.map((line) => [...line].length));
    if (lines.length === 2) return longest >= 3 ? 17 : 21;
    return longest >= 3 ? 19 : 25;
}
