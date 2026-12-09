"use client";

import { useSyncExternalStore } from "react";

import { readLeaveNotice, subscribeLeaveNotice } from "./leaveNotice";

const serverSnapshot = () => false;

/** 방금 탈퇴를 마쳤으면 true. 서버에서 그릴 때와 첫 그리기에서는 항상 false 이다 */
export function useLeaveNotice(): boolean {
    return useSyncExternalStore(subscribeLeaveNotice, readLeaveNotice, serverSnapshot);
}
