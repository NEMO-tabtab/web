"use client";

import { useEffect, useState } from "react";

import { TOAST_EVENT, toastDuration } from "@/lib/toast";

/**
 * `showToast` 로 보낸 짧은 알림을 화면 아래에 띄운다. 아래에서 톡 올라왔다가 사라진다.
 * 알림 영역은 늘 있고 글만 바뀐다 — 그래야 화면 읽기 프로그램이 읽어 준다.
 */
export default function Toaster() {
    const [toast, setToast] = useState<{ message: string; key: number } | null>(null);

    useEffect(() => {
        let timer: number | undefined;
        let key = 0;
        const show = (event: Event) => {
            window.clearTimeout(timer);
            const message = (event as CustomEvent<string>).detail;
            setToast({ message, key: ++key });
            // 긴 말은 읽을 수 있게 더 오래 둔다(#99)
            timer = window.setTimeout(() => setToast(null), toastDuration(message));
        };
        window.addEventListener(TOAST_EVENT, show);
        return () => {
            window.removeEventListener(TOAST_EVENT, show);
            window.clearTimeout(timer);
        };
    }, []);

    return (
        <div role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4">
            {toast && (
                <p
                    key={toast.key}
                    className="toast-pop sticker rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-paper"
                >
                    {toast.message}
                </p>
            )}
        </div>
    );
}
