"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { Button } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { writeConsent } from "@/lib/stats/consent";
import { STATS_ENABLED, startStatsFlushing } from "@/lib/stats";
import { useStatsConsent } from "@/lib/stats/useStatsConsent";

import { StatsNotice } from "./StatsNotice";

/** 하단 메뉴의 주요 화면에서만 묻는다 — 등록·수정·스캔 중에 끼어들지 않는다 */
const ASK_ON = ["/", "/product", "/shops", "/analysis"];
/** 앱을 연 뒤 이만큼 지나서 묻는다 */
const ASK_AFTER_MS = 4_000;

/**
 * 사용 통계를 보낼지 처음 한 번 묻는다(#370, 결정 기록 0016). 고르면 다시 묻지 않고, 마이 화면에서 바꾼다.
 * 창을 그냥 닫으면 '보내지 않기'로 본다 — 동의하지 않은 것이라 보내지 않고, 다시 묻지도 않는다.
 * 통계 설정이 꺼져 있으면(지금의 운영) 묻지도 않고 아무것도 그리지 않는다.
 */
export function StatsConsentPrompt() {
    const consent = useStatsConsent();
    const pathname = usePathname();
    const [ready, setReady] = useState(false);
    // 저장소를 쓸 수 없어 고른 값이 남지 않아도, 이번에는 다시 띄우지 않는다
    const [answered, setAnswered] = useState(false);

    useEffect(() => {
        if (!STATS_ENABLED) return;
        startStatsFlushing();
        const timer = setTimeout(() => setReady(true), ASK_AFTER_MS);
        return () => clearTimeout(timer);
    }, []);

    if (!STATS_ENABLED || !ready || answered || consent !== "unset" || !ASK_ON.includes(pathname)) return null;

    const answer = (value: "granted" | "denied") => {
        writeConsent(value);
        setAnswered(true);
    };

    return (
        <Modal
            open
            onClose={() => answer("denied")}
            title="사용 통계를 보낼까요?"
            footer={
                <>
                    <Button variant="ghost" size="sm" onClick={() => answer("denied")}>
                        보내지 않기
                    </Button>
                    <Button size="sm" onClick={() => answer("granted")}>
                        보내기
                    </Button>
                </>
            }
        >
            <StatsNotice />
        </Modal>
    );
}
