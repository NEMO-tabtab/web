"use client";

import { useEffect, useState } from "react";

import { DEV_TOOLS_ALWAYS_ON, isDevToolsUnlocked } from "@/lib/devTools";

/*
 * 찜의 링크가 그림 주소일 때 그 그림을 보여 줄지(#216, 2026-12-12 결정).
 * 평소에는 꺼져 있고, 개발자 메뉴에서 켠 기기에서만 보인다. 개발자 메뉴를 잠그면 함께 꺼진 것으로 본다.
 * 그림을 저장하지 않고 그 주소에서 그때 불러오므로 인터넷이 있어야 보인다.
 */

const KEY = "nemo:wish-link-image";

export function isLinkImageOn(): boolean {
    try {
        if (window.localStorage.getItem(KEY) !== "1") return false;
    } catch {
        return false;
    }
    return DEV_TOOLS_ALWAYS_ON || isDevToolsUnlocked();
}

/** 저장소를 쓸 수 없으면(사생활 보호 모드 등) false */
export function setLinkImageOn(on: boolean): boolean {
    try {
        if (on) window.localStorage.setItem(KEY, "1");
        else window.localStorage.removeItem(KEY);
        return true;
    } catch {
        return false;
    }
}

/** 기기의 설정은 화면이 뜬 뒤에야 읽을 수 있다 — 그 전에는 꺼진 것으로 그린다 */
export function useLinkImageOn(): boolean {
    const [on, setOn] = useState(false);
    useEffect(() => setOn(isLinkImageOn()), []);
    return on;
}
