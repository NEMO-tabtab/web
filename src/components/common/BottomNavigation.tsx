"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { RegisterQuickMenu } from "@/components/product/RegisterQuickMenu";
import { NAV_TABS, isImmersive, isTabActive, type NavTabId } from "@/lib/navTabs";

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

/**
 * 등록 칸의 모양(#393) — 가운데 칸을 다른 칸과 얼마나 구별해 보일지.
 * plain: 다른 칸과 같은 줄 아이콘(+). line: 동그라미 안의 +(선으로만 구별). fill: 먹 채운 동그라미에 흰 +.
 * 앱은 `REGISTER_LOOK` 하나를 쓰고, 디자인 시스템의 하단 메뉴 화면에서 셋을 나란히 본다.
 */
export type RegisterLook = "plain" | "line" | "fill";

export const REGISTER_LOOK: RegisterLook = "line";

function IconRegister({ look }: { look: RegisterLook }) {
    if (look === "plain") {
        return (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 5 V19 M5 12 H19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
        );
    }
    // 다른 칸의 아이콘 자리(24px)보다 4px 크게 그리고 위아래로 2px 겹쳐, 하단 메뉴의 높이는 그대로 둔다
    return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="-my-0.5">
            <circle
                cx="12"
                cy="12"
                r="10.4"
                stroke="currentColor"
                strokeWidth="2"
                fill={look === "fill" ? "currentColor" : "none"}
            />
            <path
                d="M12 7.6 V16.4 M7.6 12 H16.4"
                className={look === "fill" ? "stroke-paper" : undefined}
                stroke={look === "fill" ? undefined : "currentColor"}
                strokeWidth="2"
                strokeLinecap="round"
            />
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

/** 칸마다 그리는 아이콘 — 칸의 순서와 이름, 주소는 src/lib/navTabs.ts 가 정한다 */
const ICONS = { home: IconHome, product: IconProduct, map: IconMap, my: IconMy } as const;

export interface BottomNavigationProps {
    /** 문서 페이지에서 흐름 안에 전시할 때 — fixed 대신 relative 로 둔다. */
    preview?: boolean;
    /** 가운데 등록 칸의 모양. 문서 화면에서 셋을 나란히 볼 때만 바꾼다 */
    registerLook?: RegisterLook;
}

/** 칸 하나의 모양 — 링크와 등록 버튼이 같게 보이도록 한 곳에 둔다 */
const TAB_BASE =
    "flex flex-1 flex-col items-center gap-0.5 pt-2 pb-2.5 text-[10.5px] sm:flex-none sm:gap-1 sm:py-3 sm:text-[11.5px]";

export default function BottomNavigation({ preview = false, registerLook = REGISTER_LOOK }: BottomNavigationProps) {
    const pathname = usePathname();
    const registerRef = useRef<HTMLButtonElement>(null);
    // 메뉴를 연 화면을 적어 둔다 — 화면이 바뀌면 저절로 닫힌 것이 된다(고른 길이 몰입 화면이라 하단 메뉴가 사라져도 열린 채로 남지 않는다)
    const [menuAt, setMenuAt] = useState<string | null>(null);
    const menuOpen = menuAt === pathname;

    if (!preview && isImmersive(pathname)) return null;

    const isActive = (href: string) => (preview ? href === "/" : isTabActive(href, pathname));

    const closeMenu = () => {
        setMenuAt(null);
        // 창이 닫히면 눌렀던 칸으로 포커스를 돌려 키보드로 이어 쓸 수 있게 한다
        registerRef.current?.focus();
    };

    const renderTab = ({ id, label, href }: (typeof NAV_TABS)[number]) => {
        if (id === "register") {
            // 화면이 아니라 등록 퀵 메뉴를 여는 칸 — 현재 화면 표시(aria-current)가 없다
            return (
                <button
                    key={id}
                    ref={registerRef}
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={menuOpen}
                    onClick={() => setMenuAt(pathname)}
                    className={`${TAB_BASE} ${registerLook === "plain" ? "text-ink-soft" : "text-ink"}`}
                >
                    <span className="inline-flex">
                        <IconRegister look={registerLook} />
                    </span>
                    {label}
                </button>
            );
        }

        const Icon = ICONS[id as Exclude<NavTabId, "register">];
        const active = isActive(href ?? "/");
        return (
            <Link
                key={id}
                href={href ?? "/"}
                aria-current={active ? "page" : undefined}
                className={`${TAB_BASE} ${active ? "font-bold text-ink" : "text-ink-soft"}`}
            >
                {/* 앱 색이 칠해지면 현재 탭 아이콘 뒤에 볼터치 색 알약이 깔린다(globals.css 의 .tint-mark) */}
                <span className="tint-mark inline-flex">
                    <Icon active={active} />
                </span>
                {label}
            </Link>
        );
    };

    /* 좁은 화면 = 화면 최하단 고정 탭 바.
       넓은 화면 = 왼쪽 세로 레일 — 흐름 안에 들어가 본문이 남는 가로 공간을 그대로 쓴다.
       레일 모드는 static이 아니라 relative — 물결 ::before(absolute)가 내비 자신을
       기준으로 잡혀야 오른쪽 -3px이 레일 경계에 붙는다.
       isolate — 현재 탭 알약(.tint-mark, z-index -1)이 내비 흰 바탕 아래로 숨지 않게 내비 안에 가둔다.
       등록 퀵 메뉴 창은 내비 밖에 둔다 — 내비(z-40)의 쌓임 맥락과 '주요 메뉴' 영역 안에 갇히지 않게. */
    return (
        <>
            <nav
                aria-label="주요 메뉴"
                className={
                    preview
                        ? "wavy-edge bg-paper relative isolate w-full"
                        : "wavy-edge pb-safe bg-paper isolate fixed inset-x-0 bottom-0 z-40 sm:relative sm:inset-x-auto sm:w-[92px] sm:shrink-0 sm:pb-0"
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
            <RegisterQuickMenu open={menuOpen} onClose={closeMenu} onNavigate={() => setMenuAt(null)} />
        </>
    );
}
