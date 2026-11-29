/*
 * 앱에서 만든 그림을 앱 밖으로 — 공유 창(Web Share)이 있으면 공유하고, 없으면 파일로 내려받는다(#273).
 * 누끼 스티커가 처음 쓰고, 꾸민 모습 공유(#213)도 같은 길을 쓴다. 그림은 기기에서 만들고 서버로 보내지 않는다.
 */

export type ShareOutcome = "shared" | "downloaded" | "cancelled";

/** 브라우저의 공유·내려받기. 테스트에서 바꿔 끼운다 */
export interface ShareEnv {
    canShare?: (data: ShareData) => boolean;
    share?: (data: ShareData) => Promise<void>;
    download: (file: File) => void;
}

function browserEnv(): ShareEnv {
    const nav = typeof navigator === "undefined" ? undefined : navigator;
    return {
        canShare: nav?.canShare?.bind(nav),
        share: nav?.share?.bind(nav),
        download: (file) => {
            const url = URL.createObjectURL(file);
            const link = document.createElement("a");
            link.href = url;
            link.download = file.name;
            link.click();
            // 내려받기가 시작된 뒤에 놓아 준다 — 바로 놓으면 몇몇 브라우저에서 빈 파일이 된다
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
        },
    };
}

/** 이 기기에서 파일을 공유 창으로 보낼 수 있는가. 아니면 내려받기로 간다 */
export function canShareFile(file: File, env: ShareEnv = browserEnv()): boolean {
    if (!env.share || !env.canShare) return false;
    try {
        return env.canShare({ files: [file] });
    } catch {
        return false;
    }
}

/**
 * 공유하거나 내려받는다. 사용자가 공유 창을 닫으면 "cancelled" — 오류로 알리지 않는다.
 * 공유 창이 열리지 않으면(누른 순간이 지나 막혔거나 기기가 거절) 내려받기로 넘어간다.
 * 브라우저는 누른 그 순간에만 공유 창을 열어 주므로, 파일은 누르기 전에 미리 만들어 둘 것.
 */
export async function shareOrDownload(file: File, title: string, env: ShareEnv = browserEnv()): Promise<ShareOutcome> {
    if (canShareFile(file, env)) {
        try {
            await env.share!({ files: [file], title });
            return "shared";
        } catch (error) {
            if (error instanceof Error && error.name === "AbortError") return "cancelled";
            // NotAllowedError 등 — 공유 창을 못 열었다. 내려받기로 넘어간다
        }
    }
    env.download(file);
    return "downloaded";
}

/** 파일 이름에 쓸 수 없는 글자와 띄어쓰기를 정리한다. 한글은 그대로 둔다 */
function slug(text: string): string {
    return text
        .trim()
        .replace(/[\\/:*?"<>|#%{}^~[\]`]+/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40);
}

const pad = (value: number) => String(value).padStart(2, "0");

/** 스티커 파일 이름 — nemo-<물건 이름>-<날짜>.png. 이름이 비면 sticker */
export function stickerFileName(name: string, at: Date): string {
    const date = `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}`;
    return `nemo-${slug(name) || "sticker"}-${date}.png`;
}
