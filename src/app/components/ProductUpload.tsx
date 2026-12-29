"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Button, Text } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import type { Session } from "@/lib/auth/session";
import { useSession } from "@/lib/auth/useSession";
import { usePendingUploadCount } from "@/lib/db/hooks";
import { PRODUCT_UPLOAD_ENABLED } from "@/lib/sync/config";
import { readConsent, saveConsent, subscribeConsent } from "@/lib/sync/consent";
import { startUpload } from "@/lib/sync/uploadState";

/** 아직 읽지 않은 상태 — 서버에서 그릴 때와 첫 그리기에서는 묻지 않는다 */
const unread = () => undefined;

/** 굿즈를 저장하고 이만큼 지나서 올린다. 이어서 여러 개를 저장하면(빠른 등록 등) 모아서 한 번에 보낸다(#491) */
const SAVE_UPLOAD_DELAY_MS = 3_000;

type UploadSession = Session & { user: { userIdx: number } };

/** 소셜 로그인 후 서비스 회원번호가 확인되기 전까지 이 기기의 기록을 계정에 연결하지 않는다. */
function hasUploadUserIdx(session: Session): session is UploadSession {
    return typeof session.user.userIdx === "number";
}

function UploadOnLogin({ session }: { session: UploadSession }) {
    const { userIdx, loginId } = session.user;
    const consent = useSyncExternalStore(subscribeConsent, () => readConsent(userIdx), unread);
    const pending = usePendingUploadCount();
    const [dismissed, setDismissed] = useState(false);

    // 로그인했거나 앱을 연 순간의 개수로만 묻는다 — 쓰다가 첫 기록을 저장하는 순간에 창이 튀어나오지 않게
    const [countAtOpen, setCountAtOpen] = useState<number>();
    if (pending !== undefined && countAtOpen === undefined) setCountAtOpen(pending);

    // 올리기로 한 계정은 로그인할 때와 앱을 열 때 올린다
    useEffect(() => {
        if (consent === "yes") void startUpload(session);
    }, [consent, session]);

    // 새로 저장한 굿즈는 잠시 뒤 올린다. 저장하는 화면(등록·빠른 등록·등록 대기함·백업 가져오기)이 여럿이라
    // 화면마다 부르지 않고, 올리지 않은 기록의 수가 늘어나는 것을 본다. 올라가서 줄어드는 것에는 다시 올리지 않는다
    const latestSession = useRef(session);
    latestSession.current = session;
    const lastPending = useRef<number | undefined>(undefined);
    const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    // 동의가 바뀌거나 계정이 전환되면 아직 시작하지 않은 업로드를 취소한다.
    useEffect(() => () => clearTimeout(saveTimer.current), [consent]);
    useEffect(() => {
        if (consent !== "yes" || pending === undefined) return;
        const before = lastPending.current;
        lastPending.current = pending;
        if (before === undefined || pending <= before) return;
        clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(() => void startUpload(latestSession.current), SAVE_UPLOAD_DELAY_MS);
    }, [consent, pending]);

    const dismiss = useCallback(() => setDismissed(true), []);

    return (
        <Modal
            open={consent === null && !dismissed && (countAtOpen ?? 0) > 0}
            onClose={dismiss}
            title="기록을 계정에 올릴까요?"
            footer={
                <>
                    <Button variant="ghost" onClick={() => saveConsent(userIdx, "no")}>
                        올리지 않기
                    </Button>
                    <Button onClick={() => saveConsent(userIdx, "yes")}>올리기</Button>
                </>
            }
        >
            <div className="space-y-2">
                <Text size="sm">
                    이 기기의 기록 {countAtOpen}개를 <b>{loginId}</b> 계정에 올려요. 앞으로 새로 기록한 것도 저장하면
                    바로 올라가요.
                </Text>
                {/* 되돌릴 수 없다는 말은 작은 안내가 아니라 올리기를 누르기 전에 눈에 들어와야 한다(#403) */}
                <Text size="sm" className="break-keep">
                    <b>서버에 올라간 기록은 앱에서 지울 수 없어요.</b> 올린 뒤에 기기에서 고치거나 지운 것도 서버에는
                    반영되지 않아요.
                </Text>
                <Text size="xs" tone="muted" className="break-keep">
                    올라가는 것은 이름·사진·메모·보관 장소·바코드·가격·개수·상태·브랜드·시리즈·종류·구매일·구매처예요.
                    카테고리·뽑은 곳 같은 나머지는 이 기기에만 남아요. 기기의 기록은 그대로예요.
                </Text>
            </div>
        </Modal>
    );
}

/** 로그인 뒤 기기의 기록 올리기(#281). 스위치가 꺼져 있으면 아무것도 하지 않는다 */
export default function ProductUpload() {
    const session = useSession();
    if (!PRODUCT_UPLOAD_ENABLED || !session || !hasUploadUserIdx(session)) return null;
    return <UploadOnLogin key={session.user.userIdx} session={session} />;
}
