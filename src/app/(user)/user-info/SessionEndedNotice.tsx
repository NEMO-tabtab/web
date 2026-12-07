"use client";

import { useSession, useSessionEnded } from "@/lib/auth/useSession";

/**
 * 로그인이 만료돼 앱이 로그아웃시켰을 때만 보인다(#376) — 프로필 카드 바로 아래에 둬서 첫 화면에서 보이게.
 * 직접 로그아웃한 사람에게는 보이지 않고, 다시 로그인하면 사라진다.
 */
export function SessionEndedNotice() {
    const session = useSession();
    const ended = useSessionEnded();
    if (session || !ended) return null;

    return (
        <p role="status" className="sticker rounded-nemo bg-paper px-4 py-3 text-sm">
            로그인 시간이 지나서 로그아웃됐어요. 다시 로그인해 주세요. 기록한 물건은 이 기기에 그대로 있어요.
        </p>
    );
}
