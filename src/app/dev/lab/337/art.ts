/*
 * 키링 앞면에 붙일 예시 스티커 그림(#337). 사용자의 사진이 아니라 여기서 그린 도형이다(docs/experiments.md E4).
 * 앱에서는 이 자리에 물건의 누끼 스티커가 들어간다.
 */

export const DESIGN_COUNT = 12;
/** 그림을 그릴 한 변의 칸 수. 윤곽도 이 그림의 투명한 부분에서 딴다 */
export const ART_SIZE = 256;

const INK = "#222";

const SHAPES = [
    {
        silhouette: `<circle cx="50" cy="52" r="32"/>`,
        detail: (hue: number) =>
            `<path d="M18 52 A32 32 0 0 1 82 52 Z" fill="hsl(${(hue + 40) % 360} 80% 88%)"/>` +
            `<path d="M18 52 A32 32 0 0 0 82 52 Z" fill="hsl(${hue} 70% 72%)"/>` +
            `<circle cx="50" cy="52" r="32" fill="none"/><line x1="18" y1="52" x2="82" y2="52"/>` +
            `<ellipse cx="37" cy="36" rx="7" ry="4" fill="#fff" stroke="none" transform="rotate(-30 37 36)"/>`,
    },
    {
        silhouette: `<circle cx="50" cy="56" r="28"/><circle cx="28" cy="30" r="11"/><circle cx="72" cy="30" r="11"/>`,
        detail: (hue: number) =>
            `<circle cx="28" cy="30" r="11" fill="hsl(${hue} 55% 76%)"/><circle cx="72" cy="30" r="11" fill="hsl(${hue} 55% 76%)"/>` +
            `<circle cx="50" cy="56" r="28" fill="hsl(${hue} 55% 76%)"/>` +
            `<circle cx="40" cy="52" r="2.6" fill="${INK}" stroke="none"/><circle cx="60" cy="52" r="2.6" fill="${INK}" stroke="none"/>` +
            `<ellipse cx="50" cy="61" rx="5" ry="3.5" fill="#fff"/><circle cx="32" cy="61" r="3.5" fill="#f4a3a3" stroke="none"/><circle cx="68" cy="61" r="3.5" fill="#f4a3a3" stroke="none"/>`,
    },
    {
        silhouette: `<polygon points="50,10 62,37 91,40 69,59 76,88 50,72 24,88 31,59 9,40 38,37"/>`,
        detail: (hue: number) =>
            `<polygon points="50,10 62,37 91,40 69,59 76,88 50,72 24,88 31,59 9,40 38,37" fill="hsl(${(hue + 50) % 360} 85% 74%)"/>` +
            `<circle cx="43" cy="50" r="2.4" fill="${INK}" stroke="none"/><circle cx="57" cy="50" r="2.4" fill="${INK}" stroke="none"/>` +
            `<path d="M45 58 Q50 63 55 58" fill="none"/>`,
    },
    {
        silhouette: `<path d="M20 86 V48 A30 30 0 0 1 80 48 V86 L69 77 L59 86 L50 77 L41 86 L31 77 Z"/>`,
        detail: (hue: number) =>
            `<path d="M20 86 V48 A30 30 0 0 1 80 48 V86 L69 77 L59 86 L50 77 L41 86 L31 77 Z" fill="hsl(${hue} 60% 86%)"/>` +
            `<circle cx="41" cy="48" r="3" fill="${INK}" stroke="none"/><circle cx="59" cy="48" r="3" fill="${INK}" stroke="none"/>` +
            `<ellipse cx="50" cy="58" rx="4" ry="3" fill="#fff"/><circle cx="31" cy="57" r="3.5" fill="#f4a3a3" stroke="none"/><circle cx="69" cy="57" r="3.5" fill="#f4a3a3" stroke="none"/>`,
    },
] as const;

/** 번호마다 다른 그림의 SVG. 앱의 누끼처럼 먹선과 종이색 테두리를 두른다 */
export function stickerSvg(design: number): string {
    const shape = SHAPES[design % SHAPES.length];
    const hue = (Math.floor(design / SHAPES.length) * 120 + (design % SHAPES.length) * 37 + 10) % 360;
    const outline = (color: string, width: number) =>
        `<g fill="${color}" stroke="${color}" stroke-width="${width}" stroke-linejoin="round">${shape.silhouette}</g>`;
    return (
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
        outline(INK, 11) +
        outline("#fff", 6.5) +
        `<g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${shape.detail(hue)}</g>` +
        `</svg>`
    );
}

export interface DesignArt {
    canvas: HTMLCanvasElement;
    /** 칸마다 모양이 있으면 1 */
    mask: Uint8Array;
}

const cache = new Map<number, Promise<DesignArt>>();

/** 번호의 그림을 그려 캔버스와 모양 마스크를 돌려준다. 한 번 그린 것은 기억한다 */
export function loadDesign(design: number): Promise<DesignArt> {
    const found = cache.get(design);
    if (found) return found;
    const made = new Promise<DesignArt>((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = ART_SIZE;
            canvas.height = ART_SIZE;
            const context = canvas.getContext("2d", { willReadFrequently: true });
            if (!context) {
                reject(new Error("그림을 그릴 수 없어요"));
                return;
            }
            context.drawImage(image, 0, 0, ART_SIZE, ART_SIZE);
            const { data } = context.getImageData(0, 0, ART_SIZE, ART_SIZE);
            const mask = new Uint8Array(ART_SIZE * ART_SIZE);
            for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] > 128 ? 1 : 0;
            resolve({ canvas, mask });
        };
        image.onerror = () => reject(new Error("예시 그림을 읽지 못했어요"));
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(stickerSvg(design))}`;
    });
    cache.set(design, made);
    return made;
}
