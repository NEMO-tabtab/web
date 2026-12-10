/*
 * 글자 대비 계산(#390). WCAG 2.x 의 상대 휘도와 대비 비율을 그대로 따른다.
 * 본문 글자는 4.5:1, 큰 글자와 화면 부품의 경계선은 3:1 이상이어야 한다.
 * 색 시험 화면(/dev/lab/390)에서 시작했고, 앱에 붙이면서 이곳으로 옮겼다. 쓰는 곳은 pairs.ts 와 tokens.test.ts 다.
 */

export type Rgb = readonly [number, number, number];

/** `#rgb` 나 `#rrggbb` 를 숫자 셋으로. 읽을 수 없으면 null */
export function parseHex(hex: string): Rgb | null {
    const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
    if (!match) return null;
    const digits = match[1].length === 3 ? [...match[1]].map((char) => char + char).join("") : match[1];
    return [0, 2, 4].map((start) => parseInt(digits.slice(start, start + 2), 16)) as unknown as Rgb;
}

const toLinear = (channel: number): number => {
    const scaled = channel / 255;
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
};

/** 상대 휘도(0 검정 ~ 1 흰색). 읽을 수 없는 색은 NaN */
export function relativeLuminance(hex: string): number {
    const rgb = parseHex(hex);
    if (!rgb) return Number.NaN;
    const [r, g, b] = rgb.map(toLinear);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 두 색의 대비 비율(1 ~ 21). 순서는 상관없다 */
export function contrastRatio(a: string, b: string): number {
    const [bright, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
    return (bright + 0.05) / (dark + 0.05);
}

/** 앞 색을 `alpha` 만큼 뒤 색 위에 얹은 색(`text-paper/70` 같은 투명도 글자를 가늠한다) */
export function mixOver(front: string, back: string, alpha: number): string {
    const f = parseHex(front);
    const b = parseHex(back);
    if (!f || !b) return back;
    const mixed = f.map((channel, index) => Math.round(channel * alpha + b[index] * (1 - alpha)));
    return `#${mixed.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

/** 기준을 넘는가. 기준에 못 미치면 소수점 아래에서 반올림되어 통과로 보이지 않게 비교는 원래 값으로 한다 */
export const meets = (ratio: number, need: number): boolean => Number.isFinite(ratio) && ratio >= need;

/** 화면에 보이는 비율. 4.499 가 4.5 로 둥글려 통과처럼 보이지 않게 소수점 둘째 자리에서 버린다 */
export const showRatio = (ratio: number): string =>
    Number.isFinite(ratio) ? (Math.floor(ratio * 100) / 100).toFixed(2) : "—";
