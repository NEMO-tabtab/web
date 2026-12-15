"use client";

import React from "react";

import { cn } from "@/lib/cn";

export interface ActionBarProps {
    children: React.ReactNode;
    className?: string;
}

/** 첫 그림에서 바 높이를 모를 때 비워 두는 자리(px). 단추 하나짜리 바와 비슷하다 */
const FALLBACK_HEIGHT = 88;
/** `PageShell` 의 아래 여백(`pb-8`). 빈칸은 이만큼 덜어 낸다 */
const PAGE_BOTTOM_PADDING = 32;

/**
 * 화면 아래에 붙는 저장 바(#497). 긴 화면의 주 버튼(기록하기·저장)이 스크롤해도 늘 보이게 한다. 화면당 하나, 먹 채움 버튼 하나와
 * 그 버튼에 붙는 안내·오류 글만 둔다 — 삭제처럼 실수로 누르면 곤란한 버튼은 바 밖(폼 안, 바 위)에 둔다.
 *
 * 바는 `position: fixed` 로 화면 맨 아래에 있고, 본문 맨 끝에는 바 높이만큼 빈칸을 둔다(글이 바 뒤에 가려지지 않는다). 내용이
 * 화면보다 짧은 태블릿에서도 바가 내용 바로 밑이 아니라 화면 바닥에 있게 하려고 `sticky` 대신 `fixed` 를 쓴다. 바 높이는 안내·오류 글이
 * 생기고 사라질 때마다 다시 잰다. 폼 안에 두어도 제출 버튼은 그대로 동작한다.
 *
 * 규칙:
 * - **페이지(`PageShell`)의 맨 아래 자식, 또는 폼의 마지막 자식**에 둔다(빈칸이 본문 맨 끝에 오도록).
 * - 하단 메뉴가 보이는 화면에서는 쓰지 않는다. 바가 떠 있는 메뉴와 겹친다. 메뉴를 숨기는 몰입 화면(`isImmersive`)에서 쓴다.
 *
 * 태블릿 등 넓은 화면(`sm` 이상)에서는 본문 폭(`PageShell`의 `max-w-3xl`) 안에서 위쪽 모서리가 둥근 종이 조각이 되고, 단추는 너무
 * 길어지지 않게 가운데에 모은다. 아이폰의 홈 표시줄 자리(`safe-area-inset-bottom`)를 비운다.
 *
 * 휴대폰을 가로로 돌려 화면 높이가 500px 이하이면 막대가 화면의 5분의 1을 차지하지 않게 위아래 여백과 단추 높이(48→40px)를 줄인다.
 * 높이가 넉넉한 태블릿 가로는 그대로다(2026-12-15 사용자 결정, #497). 키보드가 올라오면 막대는 키보드 뒤에 숨는다 — 입력 칸을
 * 가리지 않는다.
 */
export function ActionBar({ children, className }: ActionBarProps) {
    const barRef = React.useRef<HTMLDivElement>(null);
    const [height, setHeight] = React.useState(FALLBACK_HEIGHT);

    React.useLayoutEffect(() => {
        const bar = barRef.current;
        if (!bar) return;
        const measure = () => setHeight(Math.ceil(bar.getBoundingClientRect().height));
        measure();
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(measure);
        observer.observe(bar);
        return () => observer.disconnect();
    }, []);

    return (
        <>
            <div aria-hidden="true" style={{ height: Math.max(0, height - PAGE_BOTTOM_PADDING) }} />
            <div
                ref={barRef}
                className={cn(
                    "fixed inset-x-0 bottom-0 z-30 mx-auto max-w-3xl border-t-2 border-ink bg-paper px-4 pt-3",
                    "pb-[calc(0.75rem+env(safe-area-inset-bottom))]",
                    "sm:rounded-t-nemo sm:border-x-2",
                    // 가로로 돌린 작은 휴대폰: 클래스는 통째로 적어야 Tailwind 가 찾는다
                    "[@media(orientation:landscape)_and_(max-height:500px)]:pt-1.5",
                    "[@media(orientation:landscape)_and_(max-height:500px)]:pb-[calc(0.375rem+env(safe-area-inset-bottom))]",
                    className,
                )}
            >
                <div className="mx-auto w-full max-w-md space-y-2 [@media(orientation:landscape)_and_(max-height:500px)]:[&_button]:h-10">
                    {children}
                </div>
            </div>
        </>
    );
}
