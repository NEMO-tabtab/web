import type { ImageCutout } from "@/lib/db";

/*
 * 아직 오리지 않은 물건(#270). 목록 위의 "한꺼번에 오리기" 줄이 쓴다.
 * 한 번 오려 봤는데 못 오린 사진은 기기에 적어 두고 다시 세지 않는다 — 몇 번을 눌러도 같은 사진이 남아 있으면 줄이 사라지지 않는다.
 */

/** 이 기기의 저장소(localStorage). 테스트에서 바꿔 끼운다 */
export interface KeyValueStore {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}

const FAILED_KEY = "nemo:cutout-failed";
/** 적어 둘 못 오린 사진 수. 넘치면 오래된 것부터 잊는다 — 잊은 사진은 다음에 한 번 더 오려 볼 뿐이다 */
export const MAX_FAILED = 500;
const DISMISSED_KEY = "nemo:cutout-offer-dismissed";

interface CoverLike {
    product: { id: string };
    cover: { id: string; cutout?: Pick<ImageCutout, "method"> | null } | undefined;
}

/** 대표 사진은 있는데 오리지 않았고, 못 오린 적도 없는 물건 */
export function pendingCutouts(covers: readonly CoverLike[], failed: ReadonlySet<string>): string[] {
    return covers
        .filter(({ cover }) => cover && !cover.cutout && !failed.has(cover.id))
        .map(({ product }) => product.id);
}

function browserStore(): KeyValueStore | null {
    try {
        return typeof localStorage === "undefined" ? null : localStorage;
    } catch {
        // 사생활 보호 모드 등에서는 저장소를 못 쓴다
        return null;
    }
}

function readList(store: KeyValueStore | null, key: string): string[] {
    try {
        const parsed: unknown = JSON.parse(store?.getItem(key) ?? "[]");
        return Array.isArray(parsed) ? parsed.filter((each): each is string => typeof each === "string") : [];
    } catch {
        return [];
    }
}

/** 못 오린 사진의 id */
export function readFailed(store = browserStore()): Set<string> {
    return new Set(readList(store, FAILED_KEY));
}

export function rememberFailed(imageId: string, store = browserStore()): void {
    const list = readList(store, FAILED_KEY).filter((id) => id !== imageId);
    list.push(imageId);
    try {
        store?.setItem(FAILED_KEY, JSON.stringify(list.slice(-MAX_FAILED)));
    } catch {
        // 못 적으면 다음에 그 사진을 한 번 더 오려 볼 뿐이다
    }
}

/**
 * "한꺼번에 오리기" 줄을 보여 줄까. 닫은 적이 있으면, 그때보다 오리지 않은 물건이 늘었을 때만 다시 보여 준다 —
 * 누끼를 쓰지 않으려는 사람에게 목록을 열 때마다 같은 줄을 들이밀지 않으려는 것이다.
 */
export function shouldOffer(pending: number, store = browserStore()): boolean {
    if (pending === 0) return false;
    const dismissedAt = Number(store?.getItem(DISMISSED_KEY) ?? Number.NaN);
    return Number.isNaN(dismissedAt) || pending > dismissedAt;
}

/** 줄을 닫는다. 그때의 오리지 않은 물건 수를 적어 둔다 */
export function dismissOffer(pending: number, store = browserStore()): void {
    try {
        store?.setItem(DISMISSED_KEY, String(pending));
    } catch {
        // 못 적으면 다음에 다시 보일 뿐이다
    }
}
