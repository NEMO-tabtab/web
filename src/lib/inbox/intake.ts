/*
 * 고른 사진을 등록 대기함에 담는다(#291).
 *
 * 화면 밖에 두는 까닭: 담는 중에 화면을 옮겨도 끝까지 담기게 하려는 것이다.
 * 한 장씩 처리한다 — 휴대폰 사진 수십 장을 한꺼번에 풀면 메모리가 모자란다.
 */

import { addInboxItem, type InboxItem } from "@/lib/db/inbox";
import { newId } from "@/lib/db/products";
import { compressImage } from "@/lib/image";
import { localDay } from "@/lib/quickAdd";

export type IntakeEvent =
    /** 한 장이 담겼다. `stored` 가 false 면 기기에 남기지 못해, 화면을 벗어나면 사라진다 */
    | { kind: "added"; item: InboxItem; stored: boolean }
    /** 담는 중인 수가 바뀌었다 */
    | { kind: "progress" };

/** 테스트에서 바꿔 끼우는 것 — 줄이기는 브라우저(캔버스)에서만 돈다 */
export interface IntakeDeps {
    compress?: (photo: Blob) => Promise<Blob>;
    now?: () => number;
}

const listeners = new Set<(event: IntakeEvent) => void>();
const emit = (event: IntakeEvent) => listeners.forEach((listener) => listener(event));

let pending = 0;
let chain: Promise<void> = Promise.resolve();

/** 아직 담는 중인 사진 수 */
export const readPendingIntake = () => pending;

export function subscribeIntake(listener: (event: IntakeEvent) => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

async function takeOne(file: Blob, addedAt: number, compress: NonNullable<IntakeDeps["compress"]>) {
    try {
        const photo = await compress(file);
        const item: InboxItem = { id: newId(), photo, name: "", addedAt, addedDay: localDay(new Date(addedAt)) };
        let stored = true;
        try {
            await addInboxItem(item);
        } catch {
            // 저장 공간이 없는 등 — 화면에는 보여 주고, 남지 않는다고 알린다
            stored = false;
        }
        emit({ kind: "added", item, stored });
    } finally {
        pending -= 1;
        emit({ kind: "progress" });
    }
}

/** 고른 순서대로 담는다. 앞서 담던 것이 있으면 그 뒤에 */
export function intakePhotos(files: readonly Blob[], deps: IntakeDeps = {}): Promise<void> {
    const { compress = compressImage, now = Date.now } = deps;
    const start = now();
    pending += files.length;
    emit({ kind: "progress" });

    files.forEach((file, order) => {
        // 한 장이 실패해도 다음 장은 담는다
        chain = chain.then(() => takeOne(file, start + order, compress)).catch(() => {});
    });
    return chain;
}
