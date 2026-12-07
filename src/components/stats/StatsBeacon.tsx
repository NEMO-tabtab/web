"use client";

import { useEffect } from "react";

import { listProducts } from "@/lib/db/products";
import { STATS_ENABLED, track } from "@/lib/stats";
import { browserStore } from "@/lib/stats/consent";
import { detectDisplay, trackDaily } from "@/lib/stats/daily";
import { isListed } from "@/lib/productSearch";
import { useStatsConsent } from "@/lib/stats/useStatsConsent";

/**
 * 앱을 열 때 하루에 한 번, 열었다는 것과 물건 수 구간을 남긴다(#371, 결정 기록 0016).
 * 동의하지 않았거나 통계 설정이 꺼져 있으면 아무것도 하지 않는다. 화면에 아무것도 그리지 않는다.
 */
export function StatsBeacon() {
    const consent = useStatsConsent();

    useEffect(() => {
        if (!STATS_ENABLED || consent !== "granted") return;
        // 어떻게 열었는지는 지금(앱을 막 연 때) 봐야 한다 — 참조 주소가 화면을 옮기면 바뀐다
        const display = detectDisplay({
            referrer: document.referrer,
            standalone: window.matchMedia?.("(display-mode: standalone)").matches ?? false,
        });
        void trackDaily({
            store: browserStore(),
            track,
            now: () => new Date(),
            display,
            appVersion: (process.env.NEXT_PUBLIC_APP_VERSION ?? "0").slice(0, 12),
            // 이름·값은 읽어도 쓰지 않는다 — 센 숫자만 구간으로 바꿔 남긴다
            counts: async () => {
                const products = await listProducts();
                return { products: products.length, listed: products.filter(isListed).length };
            },
        });
    }, [consent]);

    return null;
}
