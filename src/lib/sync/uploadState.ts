/*
 * 올리기 진행 상태 — 올리기를 시작하는 곳(전역)과 보여 주는 곳(마이 화면)이 함께 본다.
 * 한 번에 하나만 돈다. 탭을 여러 개 열어도 같은 기록을 두 번 보내지 않게 잠금을 건다.
 */

import { renewSession } from "@/lib/auth/renew";
import { readSession, type Session } from "@/lib/auth/session";

import { uploadPendingProducts, type UploadResult } from "./productUpload";

export type UploadState = { phase: "idle" } | ({ phase: "uploading" | "finished"; userIdx: number } & UploadResult);

const IDLE: UploadState = { phase: "idle" };

let state: UploadState = IDLE;
let running = false;
const listeners = new Set<() => void>();

function set(next: UploadState) {
    state = next;
    listeners.forEach((listener) => listener());
}

export const readUploadState = () => state;
export const idleUploadState = () => IDLE;

export function subscribeUploadState(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** 다른 탭이 올리는 중이면 아무것도 하지 않는다. Web Locks 가 없는 브라우저에서는 그냥 실행한다 */
async function exclusively(run: () => Promise<void>) {
    const locks = globalThis.navigator?.locks;
    if (!locks) return run();
    await locks.request("nemo-product-upload", { ifAvailable: true }, async (lock) => {
        if (lock) await run();
    });
}

export async function startUpload(session: Session): Promise<void> {
    if (running) return;
    running = true;

    const { userIdx } = session.user;
    let latest: UploadResult = { total: 0, uploaded: 0 };
    const report = (phase: "uploading" | "finished") => set({ phase, userIdx, ...latest });

    try {
        await exclusively(async () => {
            latest = await uploadPendingProducts({
                userIdx,
                token: session.token,
                isSameAccount: () => readSession()?.user.userIdx === userIdx,
                // 서버가 로그인을 받아 주지 않으면 한 번 갱신해 본다. 갱신하지 못하면 로그아웃과 안내까지 renewSession 이 한다
                renewToken: async () => ((await renewSession()) === "renewed" ? (readSession()?.token ?? null) : null),
                onProgress: (uploaded, total) => {
                    latest = { uploaded, total };
                    report("uploading");
                },
            });
            if (latest.total > 0) report("finished");
        });
    } catch {
        // 기기 저장소를 읽지 못한 경우 — 기록은 그대로이고 다음에 다시 올린다
        if (latest.total > 0) report("finished");
    } finally {
        running = false;
    }
}
