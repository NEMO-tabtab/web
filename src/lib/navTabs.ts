/*
 * 하단 메뉴의 칸 구성과 몰입 화면 규칙(#393). 화면(BottomNavigation)과 떼어 둔 순수 데이터·함수라 테스트로 확인한다.
 * 규칙: 하단 메뉴는 다섯 칸을 지키고(앱의 /design-system/navigation '갈래'), 등록은 가운데 칸이다.
 */

export type NavTabId = "home" | "product" | "register" | "map" | "my";

export interface NavTab {
    id: NavTabId;
    /** 칸에 보이는 이름. 이름을 바꿀 때는 여기 한 곳만 고친다 */
    label: string;
    /** 누르면 가는 화면. 등록은 곧바로 빠른 등록으로 간다 */
    href: string;
}

/** 왼쪽(위)부터. 다섯 칸에서 늘리지 않는다 — 여섯 번째가 필요하면 메뉴가 아니라 정보 구조를 고친다 */
export const NAV_TABS = [
    { id: "home", label: "홈", href: "/" },
    { id: "product", label: "굿즈", href: "/product" },
    { id: "register", label: "등록", href: "/product/quick" },
    { id: "map", label: "지도", href: "/shops" },
    { id: "my", label: "마이", href: "/user-info" },
] as const satisfies readonly NavTab[];

/** 몰입 플로우 — 하단 메뉴를 숨긴다(등록 저장 바·스캐너와의 충돌 방지). 등록 칸이 보내는 빠른 등록도 여기 든다 */
export const IMMERSIVE_ROUTES = [
    "/product/add",
    "/product/quick",
    "/product/edit",
    "/product/wish/edit",
    "/barcode",
] as const;

/** 이 화면에서 하단 메뉴를 숨기는가 */
export function isImmersive(pathname: string): boolean {
    return IMMERSIVE_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

/** 이 칸이 지금 화면인가. 홈은 그 화면일 때만, 굿즈는 목록과 찜(#218)일 때, 나머지는 그 아래 화면도 같은 칸으로 본다 */
export function isTabActive(href: string, pathname: string): boolean {
    if (href === "/") return pathname === "/";
    if (href === "/product") return pathname === "/product" || pathname === "/product/wish";
    return pathname.startsWith(href);
}

/**
 * 이 화면 아래에 하단 메뉴 자리(좁은 화면에서 떠 있는 바)를 비워 두는가. 메뉴를 숨기는 몰입 화면에서는 비우지 않는다 —
 * 비워 두면 화면 아래에 붙는 저장 바(ActionBar)가 화면 끝에 닿지 못하고 쓸모없는 빈 띠가 남는다(#497)
 */
export function reservesNavSpace(pathname: string): boolean {
    return !isImmersive(pathname);
}
