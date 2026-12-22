import Link from "next/link";

import { Card, Text } from "@/components/common";
import { EXTENDED_PRODUCT_LIMIT } from "@/lib/quota/productLimit";
import type { ProductRoom } from "@/lib/quota/useProductRoom";

/** 이만큼 남았을 때부터 미리 알려 준다. 처음부터 계속 띄우면 잔소리가 된다 */
export const LIMIT_WARN_ROOM = 3;

/** 안내를 띄울 때인지 — 로그인하지 않았고, 곧 차거나 이미 찼을 때 */
export const shouldShowLimit = ({ ready, loggedIn, room }: ProductRoom): boolean =>
    ready && !loggedIn && room <= LIMIT_WARN_ROOM;

export interface ProductLimitNoticeProps {
    quota: ProductRoom;
    /** 이번에 담으려는 수 — 더 담을 수 있는 수보다 많으면 일부만 담는다고 알린다 */
    wanted?: number;
    className?: string;
}

/**
 * 로그인하지 않으면 물건을 10개까지(한 번 늘려 받으면 30개까지) 담을 수 있다는 안내(#311, #482)와 로그인으로 가는 길.
 * 곧 찰 때와 이미 찼을 때만 뜬다(`shouldShowLimit`). 탓하지 않고, 다음에 할 일을 적는다(U7).
 */
export function ProductLimitNotice({ quota, wanted = 0, className }: ProductLimitNoticeProps) {
    if (!shouldShowLimit(quota)) return null;
    const { room, limit, extended } = quota;

    const headline = room <= 0 ? `물건을 ${limit}개 다 담았어요` : `로그인하지 않으면 ${limit}개까지 담을 수 있어요`;
    const grow = `${EXTENDED_PRODUCT_LIMIT}개까지 늘려 드려요`;
    let detail: string;
    if (room <= 0) {
        detail = extended
            ? "로그인하면 개수 제한 없이 이어서 담을 수 있어요. 담아 둔 물건은 그대로예요."
            : `더 담으면 ${grow}. 로그인하면 제한이 없어요.`;
    } else if (wanted > room) {
        // 늘려 받을 수 있으면 일부만 담지 않고 누를 때 창이 뜬다. 이미 늘려 받았으면 남은 자리만 기록한다
        detail = extended
            ? `${room}개만 더 담을 수 있어서, 앞의 ${room}개를 기록하고 나머지는 남겨 둬요.`
            : `${room}개 더 담을 수 있어요. 넘치면 ${grow}.`;
    } else {
        detail = `${room}개 더 담을 수 있어요. 로그인하면 제한이 없어져요.`;
    }

    return (
        <Card padding="sm" className={className}>
            <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                    <Text size="sm" weight="bold" role="status">
                        {headline}
                    </Text>
                    <Text size="xs" tone="muted">
                        {detail}
                    </Text>
                </div>
                <Link href="/login" className="hit-44 shrink-0 text-sub font-bold underline underline-offset-4">
                    로그인
                </Link>
            </div>
        </Card>
    );
}
