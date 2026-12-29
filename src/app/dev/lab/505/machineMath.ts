/** `translate(12.5 -3)` 같은 이동 문자열에서 숫자를 읽는다. 읽지 못하면 (0, 0) */
export function readTranslate(transform: string | undefined): { x: number; y: number } {
    const match = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/.exec(transform ?? "");
    return match ? { x: Number(match[1]), y: Number(match[2]) } : { x: 0, y: 0 };
}
