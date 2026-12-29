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

/** 올리는 중에 올리라는 요청이 또 왔다 — 방금 저장한 기록이 이번 올리기에 빠졌을 수 있다(#491) */
let rerunRequested = false;

/** 로그아웃했거나 다른 계정으로 전환했다면 이전 업로드에 새 토큰을 넘기지 않는다. */
function readSessionFor(userIdx: number): Session | null {
    const current = readSession();
    return current?.user.userIdx === userIdx ? current : null;
}

/**
 * 올리지 않은 기록을 올린다. 이미 올리는 중이면 끝난 뒤에 한 번 더 훑는다 —
 * 올리는 도중에 새로 저장한 기록은 이번 올리기의 목록에 없기 때문이다.
 */
export async function startUpload(session: Session): Promise<void> {
    // 서비스 회원번호가 없는 소셜 세션은 진행 중인 업로드의 재실행도 요청하지 않는다.
    const { userIdx } = session.user;
    if (typeof userIdx !== "number" || !Number.isSafeInteger(userIdx)) return;

    if (running) {
        rerunRequested = true;
        return;
    }
    running = true;

    try {
        let current: Session | null = session;
        do {
            rerunRequested = false;
            await uploadOnce(userIdx, current.token);
            // 이어서 올릴 때는 같은 계정의 최신 토큰을 쓴다.
            current = readSessionFor(userIdx);
        } while (rerunRequested && current);
    } finally {
        running = false;
    }
}

async function uploadOnce(userIdx: number, token: string): Promise<void> {
    let latest: UploadResult = { total: 0, uploaded: 0 };
    const report = (phase: "uploading" | "finished") => set({ phase, userIdx, ...latest });

    try {
        await exclusively(async () => {
            latest = await uploadPendingProducts({
                userIdx,
                token,
                isSameAccount: () => readSessionFor(userIdx) !== null,
                // 서버가 로그인을 받아 주지 않으면 한 번 갱신해 본다. 갱신하지 못하면 로그아웃과 안내까지 renewSession 이 한다
                renewToken: async () => {
                    if ((await renewSession()) !== "renewed") return null;
                    return readSessionFor(userIdx)?.token ?? null;
                },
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
    }
}
