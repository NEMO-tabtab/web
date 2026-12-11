import { loadToCanvas, stickerFromStored, toPngBlob } from "@/lib/cutout/render";
import { COLOR_TOKENS } from "@/lib/designTokens/colors";
import { listingCardText, wrapLines, type ListingCardInput, type ListingCardText } from "@/lib/listingCard";
import { stickerFileName } from "@/lib/share";

/*
 * 판매 카드 그림을 그린다(#363). 브라우저에서만 돈다 — 캔버스로 기기 안에서 그리고 서버로 보내지 않는다.
 * 글을 정하는 계산은 listingCard.ts 에 있다.
 */

const WIDTH = 1080;
const MARGIN = 88;
const { ink: INK, inkSoft: INK_SOFT, paper: PAPER, cream: CREAM } = COLOR_TOKENS; // 캔버스에는 클래스를 쓸 수 없어 토큰 값을 가져온다
/* 앱의 글꼴과 같다(#464) — 표지·물건 이름·앱 이름은 제목 글꼴(개구), 시리즈·값·설명은 본문 글꼴(나눔스퀘어라운드).
 * 캔버스는 글꼴을 스스로 받지 않으므로 그리기 전에 loadCardFont 로 받는다 */
const TITLE_FONT = '"Gaegu", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const BODY_FONT = '"NanumSquareRound", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const PICTURE_HEIGHT = 640;

function roundRect(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
}

/** 그림을 칸 안에 넣는다. contain = 통째로(스티커), cover = 칸을 채우고 넘치는 곳은 자른다(사진) */
function drawFitted(
    context: CanvasRenderingContext2D,
    picture: HTMLCanvasElement,
    box: { x: number; y: number; w: number; h: number },
    mode: "contain" | "cover",
) {
    const scale =
        mode === "contain"
            ? Math.min(box.w / picture.width, box.h / picture.height)
            : Math.max(box.w / picture.width, box.h / picture.height);
    const w = picture.width * scale;
    const h = picture.height * scale;
    context.drawImage(picture, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
}

/**
 * 카드를 그린다. `picture` 가 있으면 위쪽 칸에 넣고(스티커면 통째로, 사진이면 칸을 채워), 없으면 칸을 두지 않는다.
 * 높이는 글의 양에 맞춰 정해진다.
 */
export function drawListingCard(
    text: ListingCardText,
    picture: { canvas: HTMLCanvasElement; sticker: boolean } | null,
): HTMLCanvasElement {
    const measureCanvas = document.createElement("canvas");
    const measureContext = measureCanvas.getContext("2d")!;
    const innerWidth = WIDTH - MARGIN * 2;
    const measureWith = (font: string) => (value: string) => {
        measureContext.font = font;
        return measureContext.measureText(value).width;
    };

    const titleFont = `700 64px ${TITLE_FONT}`;
    const seriesFont = `400 40px ${BODY_FONT}`;
    const priceFont = `700 88px ${BODY_FONT}`;
    const noteFont = `400 40px ${BODY_FONT}`;

    const titleLines = wrapLines(
        measureWith(titleFont),
        text.quantity ? `${text.title} · ${text.quantity}` : text.title,
        innerWidth,
        2,
    );
    const seriesLines = text.series ? wrapLines(measureWith(seriesFont), text.series, innerWidth, 1) : [];
    const noteLines = text.note ? wrapLines(measureWith(noteFont), text.note, innerWidth, 3) : [];

    // 위에서 아래로 쌓는 칸의 높이를 먼저 더해 캔버스 높이를 정한다
    let height = MARGIN + 72 + 32; // 위 여백, 표지, 간격
    if (picture) height += PICTURE_HEIGHT + 48;
    height += titleLines.length * 80;
    if (seriesLines.length) height += 20 + 52;
    if (text.price) height += 28 + 112;
    if (noteLines.length) height += 28 + noteLines.length * 54;
    height += 96 + 56 + MARGIN / 2; // 간격, 맨 아래 표시, 아래 여백

    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = height;
    const context = canvas.getContext("2d")!;
    context.textBaseline = "top";

    // 종이 한 장 — 흰 바탕에 먹선
    context.fillStyle = PAPER;
    context.fillRect(0, 0, WIDTH, height);
    context.lineWidth = 8;
    context.strokeStyle = INK;
    roundRect(context, 24, 24, WIDTH - 48, height - 48, 56);
    context.stroke();

    let y = MARGIN;

    // 표지: 먹 채움 알약
    context.font = `700 40px ${TITLE_FONT}`;
    const badgeWidth = context.measureText(text.badge).width + 64;
    context.fillStyle = INK;
    roundRect(context, MARGIN, y, badgeWidth, 72, 36);
    context.fill();
    context.fillStyle = PAPER;
    context.fillText(text.badge, MARGIN + 32, y + 16);
    y += 72 + 32;

    if (picture) {
        context.fillStyle = CREAM;
        roundRect(context, MARGIN, y, innerWidth, PICTURE_HEIGHT, 40);
        context.fill();
        context.save();
        roundRect(context, MARGIN, y, innerWidth, PICTURE_HEIGHT, 40);
        context.clip();
        const pad = picture.sticker ? 36 : 0;
        drawFitted(
            context,
            picture.canvas,
            { x: MARGIN + pad, y: y + pad, w: innerWidth - pad * 2, h: PICTURE_HEIGHT - pad * 2 },
            picture.sticker ? "contain" : "cover",
        );
        context.restore();
        y += PICTURE_HEIGHT + 48;
    }

    context.fillStyle = INK;
    context.font = titleFont;
    for (const line of titleLines) {
        context.fillText(line, MARGIN, y);
        y += 80;
    }

    if (seriesLines.length) {
        y += 20 - 8;
        context.fillStyle = INK_SOFT;
        context.font = seriesFont;
        context.fillText(seriesLines[0], MARGIN, y);
        y += 52 + 8;
    }

    if (text.price) {
        y += 28;
        context.fillStyle = INK;
        context.font = priceFont;
        context.fillText(text.price, MARGIN, y);
        y += 112;
    }

    if (noteLines.length) {
        y += 28;
        context.fillStyle = INK_SOFT;
        context.font = noteFont;
        for (const line of noteLines) {
            context.fillText(line, MARGIN, y);
            y += 54;
        }
    }

    // 맨 아래 오른쪽: 작은 앱 이름
    context.fillStyle = INK_SOFT;
    context.font = `700 32px ${TITLE_FONT}`;
    context.textAlign = "right";
    context.fillText("네모", WIDTH - MARGIN, height - MARGIN / 2 - 56);
    context.textAlign = "left";

    return canvas;
}

/**
 * 카드에 적을 글자의 글꼴을 먼저 받아 둔다. 캔버스는 글꼴을 스스로 받지 않아서, 받아 두지 않으면 기기 글꼴로 그려지고
 * 글자 폭을 잰 값도 어긋난다. 받지 못하면(인터넷이 없고 처음 보는 글자) 기기 글꼴로 그린다.
 */
async function loadCardFont(text: ListingCardText): Promise<void> {
    const sample = [text.badge, text.title, text.quantity, text.series, text.price, text.note, "네모"]
        .filter(Boolean)
        .join(" ");
    // 하나를 받지 못해도 나머지는 기다리고, 카드는 그린다
    await Promise.allSettled(
        [`700 40px ${TITLE_FONT}`, `400 40px ${BODY_FONT}`, `700 40px ${BODY_FONT}`].map(async (font) =>
            document.fonts.load(font, sample),
        ),
    );
}

export interface ListingCardSource extends ListingCardInput {
    /** 대표 사진. 없으면 그림 칸 없이 글만 */
    photo: Blob | null;
    /** 대표 사진에서 오린 모양(마스크 PNG). 있으면 스티커로 그린다 */
    mask: Blob | null;
}

/** 카드를 그림 파일(PNG)로 만든다. 그림은 기기 안에서 만들고 어디로도 보내지 않는다 */
export async function buildListingCard(source: ListingCardSource, at: Date = new Date()): Promise<File> {
    let picture: { canvas: HTMLCanvasElement; sticker: boolean } | null = null;
    if (source.photo) {
        const sticker = source.mask ? await stickerFromStored(source.photo, source.mask) : null;
        picture = sticker
            ? { canvas: sticker, sticker: true }
            : { canvas: await loadToCanvas(source.photo), sticker: false };
    }
    const text = listingCardText(source);
    await loadCardFont(text);
    const canvas = drawListingCard(text, picture);
    const blob = await toPngBlob(canvas);
    return new File([blob], stickerFileName(`${source.name.trim() || "물건"}-카드`, at), { type: "image/png" });
}
