"use client";

import { useSyncExternalStore } from "react";

import { readSession, readSessionEnded, subscribeSession, type Session } from "./session";

const serverSnapshot = () => null;
const clientSnapshot = () => readSession();

/** 로그인 상태. 로그인 전이면 null. 서버에서 그릴 때와 첫 그리기에서는 항상 null 이다 */
export function useSession(): Session | null {
    return useSyncExternalStore(subscribeSession, clientSnapshot, serverSnapshot);
}

const endedServerSnapshot = () => false;

/** 로그인이 만료돼 앱이 로그아웃시켰는가(#376). 다시 로그인하거나 직접 로그아웃하면 false 로 돌아간다 */
export function useSessionEnded(): boolean {
    return useSyncExternalStore(subscribeSession, readSessionEnded, endedServerSnapshot);
}
