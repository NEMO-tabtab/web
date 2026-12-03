"use client";

import { useSession } from "@/lib/auth/useSession";

/** 화면에서 AI 버튼을 보여 줄지 정한다. 로그인·로그아웃하면 바로 바뀐다. `hasAiAccess` 와 같은 기준이다 */
export function useAiAccess(): boolean {
    return useSession() !== null;
}
