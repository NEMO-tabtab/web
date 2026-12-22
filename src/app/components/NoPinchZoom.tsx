"use client";

import { useEffect } from "react";

/**
 * 아이폰 사파리는 화면 설정의 `user-scalable=no` 를 무시하고 두 손가락으로 벌리면 확대한다.
 * 사파리만 내는 제스처 이벤트(gesturestart·gesturechange)를 막아 확대를 끈다(#556).
 * 다른 브라우저에는 이 이벤트가 없어 아무 일도 하지 않는다.
 * 가게 내부 그림(FloorCanvas)의 끌기·확대는 포인터 이벤트로 하므로 이것과 상관없다.
 */
export default function NoPinchZoom() {
    useEffect(() => {
        const stop = (event: Event) => event.preventDefault();
        const options = { passive: false } as const;
        document.addEventListener("gesturestart", stop, options);
        document.addEventListener("gesturechange", stop, options);
        return () => {
            document.removeEventListener("gesturestart", stop);
            document.removeEventListener("gesturechange", stop);
        };
    }, []);

    return null;
}
