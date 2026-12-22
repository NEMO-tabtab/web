import Link from "next/link";

import { Card, Text } from "@/components/common";

export interface PhotoLimitNoticeProps {
    /** 걸러 낸 까닭을 적은 안내 문장 (`photoScreenMessage`) */
    message: string;
    className?: string;
}

/**
 * 로그인하지 않았을 때의 사진 규칙(물건당 1장, 한 장 5MB, #388)에 걸렸다는 안내와 로그인으로 가는 길.
 * 사진을 고른 순간에만 뜬다. 탓하지 않고, 로그인하면 풀린다는 것을 함께 적는다(U7).
 */
export function PhotoLimitNotice({ message, className }: PhotoLimitNoticeProps) {
    return (
        <Card padding="sm" className={className}>
            <div className="flex items-center justify-between gap-3">
                <Text size="sm" role="status" className="min-w-0">
                    {message}
                </Text>
                <Link href="/login" className="hit-44 shrink-0 text-sub font-bold underline underline-offset-4">
                    로그인
                </Link>
            </div>
        </Card>
    );
}
