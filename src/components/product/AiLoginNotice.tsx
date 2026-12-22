import Link from "next/link";

import { Text } from "@/components/common";

export interface AiLoginNoticeProps {
    /** AI 가 무엇을 해 주는지 한 줄 — 화면마다 다르다 */
    children?: React.ReactNode;
}

/**
 * 로그인하지 않았을 때 AI 버튼 자리에 놓는 안내(#324). AI 는 로그인한 사람만 쓴다.
 * 테두리는 두지 않는다 — 놓는 쪽의 상자 안에 들어간다.
 */
export function AiLoginNotice({ children = "로그인하면 AI가 사진을 보고 칸을 채워 줘요." }: AiLoginNoticeProps) {
    return (
        <div className="flex items-center justify-between gap-3">
            <Text size="xs" tone="muted">
                {children}
            </Text>
            <Link href="/login" className="hit-44 shrink-0 text-sub font-bold underline underline-offset-4">
                로그인
            </Link>
        </div>
    );
}
