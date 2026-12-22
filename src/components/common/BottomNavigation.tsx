"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { NemoSymbol } from "@/components/nemo/Nemo";
import { cn } from "@/lib/cn";
import { NAV_TABS, isImmersive, isTabActive, type NavTab, type NavTabId } from "@/lib/navTabs";

/* 손그림 라인 아이콘 — stroke 기반. 활성 상태는 색이 아니라 획 두께로 표현한다. */
function IconHome({ active }: { active: boolean }) {
    return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
                d="M4 11 L12 4 L20 11 M6 10 V19 Q6 20 7 20 H17 Q18 20 18 19 V10"
                stroke="currentColor"
                strokeWidth={active ? 2.6 : 2}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

function IconProduct({ active }: { active: boolean }) {
    return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
                d="M4 8.5 L12 4.5 L20 8.5 L20 17 L12 21 L4 17 Z"
                stroke="currentColor"
                strokeWidth={active ? 2.6 : 2}
                strokeLinejoin="round"
            />
            <path d="M4 8.5 L12 12.5 L20 8.5 M12 12.5 V21" stroke="currentColor" strokeWidth="1.7" />
        </svg>
    );
}

/** 접힌 종이 지도 — 세 폭이 지그재그로 접힌 모양 */
function IconMap({ active }: { active: boolean }) {
    return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
                d="M4 6.5 L9 4.5 L15 6.5 L20 4.5 V17.5 L15 19.5 L9 17.5 L4 19.5 Z"
                stroke="currentColor"
                strokeWidth={active ? 2.6 : 2}
                strokeLinejoin="round"
            />
            <path d="M9 4.5 V17.5 M15 6.5 V19.5" stroke="currentColor" strokeWidth="1.7" />
        </svg>
    );
}

function IconMy({ active }: { active: boolean }) {
    return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="8.5" r="3.5" stroke="currentColor" strokeWidth={active ? 2.6 : 2} />
            <path
                d="M5 20 C5.5 16 8.5 14.5 12 14.5 C15.5 14.5 18.5 16 19 20"
                stroke="currentColor"
                strokeWidth={active ? 2.6 : 2}
                strokeLinecap="round"
            />
        </svg>
    );
}

/** 칸마다 그리는 아이콘 — 칸의 순서와 이름, 주소는 src/lib/navTabs.ts 가 정한다. 등록은 아이콘이 아니라 캐릭터 버튼이다 */
const ICONS = { home: IconHome, product: IconProduct, map: IconMap, my: IconMy } as const;

export interface BottomNavigationProps {
    /** 문서 페이지에서 흐름 안에 전시할 때 — fixed 대신 relative 로 둔다. */
    preview?: boolean;
}

/** 칸 하나의 모양 — 링크와 등록 칸이 같은 높이·눌림 영역(칸 너비 × 56px 안팎)을 갖는다. 레일(넓은 화면)에서만 바뀌는 것은 따로 둔다 */
// hit-44 — 칸이 둥글어서(rounded-full, 포커스 링 모양) 좁은 화면(320px)에서는 모서리가 눌리지 않았다. 네모난 ::after 가 칸 전체를 받는다(#533)
const TAB_BAR = "hit-44 nav-pill flex flex-1 flex-col items-center gap-0.5 pt-1.5 pb-1.5 text-xs leading-[14px]";
const TAB_RAIL = "sm:flex-none sm:gap-1 sm:py-3 sm:text-xs";

/** 키보드 포커스 — 다른 누르는 것들과 같은 3px 먹선. 눌리는 칸의 모서리를 따라 그린다 */
const TAB_FOCUS = "rounded-full focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-ink";

export default function BottomNavigation({ preview = false }: BottomNavigationProps) {
    const pathname = usePathname();

    if (!preview && isImmersive(pathname)) return null;

    const isActive = (href: string) => (preview ? href === "/" : isTabActive(href, pathname));

    // 문서의 미리보기(preview)는 늘 가로 바다 — 넓은 화면의 레일 모양을 입히지 않는다
    const rail = !preview;

    const renderTab = ({ id, label, href }: NavTab) => {
        if (id === "register") return <RegisterTab key={id} label={label} href={href} rail={rail} />;

        const Icon = ICONS[id as Exclude<NavTabId, "register">];
        const active = isActive(href);
        return (
            <Link
                key={id}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(TAB_BAR, rail && TAB_RAIL, TAB_FOCUS, active ? "font-bold text-ink" : "text-ink-soft")}
            >
                <span className="inline-flex">
                    <Icon active={active} />
                </span>
                {label}
            </Link>
        );
    };

    /* 좁은 화면 = 화면 가장자리에서 띄운 둥근 바. 먹선 테두리만 두고 그림자는 쓰지 않는다(그림자 없음이 이 시스템의 규칙).
       바의 높이(테두리 포함 56px) + 아래 간격(8px) = 64px 로, 루트 레이아웃이 비워 둔 pb-16 안에 든다.
       넓은 화면 = 왼쪽 세로 레일 — 흐름 안에 들어가 본문이 남는 가로 공간을 그대로 쓴다. 물결 경계는 레일에서만 보인다.
       레일 모드는 static이 아니라 relative — 물결 ::before(absolute)가 내비 자신을
       기준으로 잡혀야 오른쪽 -3px이 레일 경계에 붙는다.
       isolate — 현재 칸 알약(.nav-pill::before, z-index -1)이 바 바탕 아래로 숨지 않게 내비 안에 가둔다. */
    return (
        <nav
            aria-label="주요 메뉴"
            className={
                preview
                    ? "wavy-edge relative isolate w-full rounded-full border-2 border-solid border-ink bg-paper before:hidden"
                    : "wavy-edge fixed inset-x-3 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] isolate z-40 rounded-full border-2 border-solid border-ink bg-paper before:hidden sm:relative sm:inset-x-auto sm:bottom-auto sm:w-[92px] sm:shrink-0 sm:rounded-none sm:border-0 sm:before:block"
            }
        >
            <div
                className={
                    preview
                        ? "flex"
                        : "flex sm:sticky sm:top-0 sm:h-dvh sm:flex-col sm:justify-center sm:gap-2 sm:pr-1.5"
                }
            >
                {NAV_TABS.map(renderTab)}
            </div>
        </nav>
    );
}

/**
 * 가운데 '등록' 칸 — 우리 캐릭터(네모)가 바 위로 솟아오른 버튼이다. 누르면 메뉴 없이 곧바로 빠른 등록으로 간다.
 * 좁은 화면에서는 캐릭터가 바 위로 솟고, 넓은 화면(세로 레일)에서는 솟지 않고 칸 안에 놓인다.
 * 이름표는 '등록'이고, 키보드 포커스는 다른 칸과 같이 칸을 둘러 그린다. 눌리면 캐릭터가 1px 내려간다(움직임 줄이기 설정이면 전환 없이).
 * 그림은 src/lib/nemo 의 심볼 그대로이고 색만 먹 바탕(tone="ink")으로 칠한다. 하단 메뉴 안의 SVG 에는 손그림 필터가
 * 자동으로 걸리는데(globals.css) 네모는 자기 필터를 이미 쓰므로 겹쳐 걸리지 않게 뺀다.
 */
function RegisterTab({ label, href, rail }: Pick<NavTab, "label" | "href"> & { rail: boolean }) {
    return (
        <Link
            href={href}
            aria-label={label}
            className={cn(TAB_BAR, rail && TAB_RAIL, TAB_FOCUS, "group font-bold text-ink")}
        >
            <span className={cn("relative block h-6 w-full", rail && "sm:h-14")}>
                <span
                    className={cn(
                        "absolute -top-6 left-1/2 block -translate-x-1/2 rounded-full",
                        rail && "sm:top-0",
                        "transition-transform group-active:translate-y-px motion-reduce:transition-none",
                    )}
                >
                    <NemoSymbol tone="ink" size={52} className="!filter-none" />
                    {/* 오른쪽 아래의 흰 + 동그라미 — '새로 담는다'는 뜻 */}
                    <svg
                        width="20"
                        height="20"
                        viewBox="0 0 20 20"
                        fill="none"
                        aria-hidden="true"
                        className="absolute -right-1 bottom-0.5"
                    >
                        <circle cx="10" cy="10" r="8.4" className="fill-paper stroke-ink" strokeWidth="2" />
                        <path d="M10 6 V14 M6 10 H14" className="stroke-ink" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                </span>
            </span>
            {label}
        </Link>
    );
}
