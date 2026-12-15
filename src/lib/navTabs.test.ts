import { describe, expect, it } from "vitest";

import { IMMERSIVE_ROUTES, NAV_TABS, isImmersive, isTabActive, reservesNavSpace } from "./navTabs";

describe("하단 메뉴의 칸 (#393)", () => {
    it("다섯 칸이고, 가운데가 등록이다", () => {
        expect(NAV_TABS).toHaveLength(5);
        expect(NAV_TABS.map((tab) => tab.label)).toEqual(["홈", "굿즈", "등록", "지도", "마이"]);
        expect(NAV_TABS[Math.floor(NAV_TABS.length / 2)].id).toBe("register");
    });

    it("등록 칸은 메뉴 없이 곧바로 빠른 등록으로 간다", () => {
        expect(NAV_TABS.find((tab) => tab.id === "register")?.href).toBe("/product/quick");
    });

    it("모든 칸이 갈 화면을 가진다", () => {
        for (const tab of NAV_TABS) expect(tab.href).toMatch(/^\//);
    });

    it("분석은 칸이 아니다 — 홈의 '분석' 링크로 들어간다", () => {
        expect(NAV_TABS.map((tab) => tab.href as string)).not.toContain("/analysis");
    });
});

describe("isImmersive — 하단 메뉴를 숨기는 화면", () => {
    it("등록·수정·빠른 등록·스캐너와 그 아래 화면에서는 숨긴다", () => {
        for (const route of IMMERSIVE_ROUTES) {
            expect(isImmersive(route)).toBe(true);
            expect(isImmersive(`${route}/anything`)).toBe(true);
        }
    });

    it("굿즈 목록·홈·지도·분석·마이에서는 보인다", () => {
        for (const path of ["/", "/product", "/shops", "/shops/view", "/analysis", "/user-info"]) {
            expect(isImmersive(path)).toBe(false);
        }
    });

    it("이름이 비슷할 뿐인 화면은 숨기지 않는다", () => {
        expect(isImmersive("/product/added")).toBe(false);
        expect(isImmersive("/barcodes")).toBe(false);
    });

    it("등록 칸이 보내는 빠른 등록은 몰입 화면이다 — 저장 바와 메뉴가 겹치지 않는다", () => {
        const register = NAV_TABS.find((tab) => tab.id === "register");
        expect(isImmersive(register?.href ?? "")).toBe(true);
    });
});

describe("reservesNavSpace — 하단 메뉴 자리를 비워 두는 화면 (#497)", () => {
    it("메뉴가 보이는 화면에서는 비운다", () => {
        for (const path of ["/", "/product", "/shops", "/analysis", "/user-info", "/signup"]) {
            expect(reservesNavSpace(path)).toBe(true);
        }
    });

    it("메뉴를 숨기는 몰입 화면에서는 비우지 않는다 — 화면 아래에 붙는 저장 바가 화면 끝에 닿게", () => {
        for (const route of IMMERSIVE_ROUTES) expect(reservesNavSpace(route)).toBe(false);
    });
});

describe("isTabActive", () => {
    it("홈은 홈 화면에서만 켜진다", () => {
        expect(isTabActive("/", "/")).toBe(true);
        expect(isTabActive("/", "/product")).toBe(false);
        expect(isTabActive("/", "/analysis")).toBe(false);
    });

    it("굿즈는 목록 화면에서만 켜진다", () => {
        expect(isTabActive("/product", "/product")).toBe(true);
        expect(isTabActive("/product", "/product/edit")).toBe(false);
    });

    it("굿즈는 찜 목록에서도 켜진다 — 가진 것과 찜은 같은 칸의 두 갈래다(#218)", () => {
        expect(isTabActive("/product", "/product/wish")).toBe(true);
        expect(isImmersive("/product/wish")).toBe(false);
        expect(isImmersive("/product/wish/edit")).toBe(true);
    });

    it("지도·마이는 그 아래 화면에서도 켜진다", () => {
        expect(isTabActive("/shops", "/shops/view")).toBe(true);
        expect(isTabActive("/user-info", "/user-info")).toBe(true);
        expect(isTabActive("/shops", "/product")).toBe(false);
    });

    it("분석 화면에서는 어느 칸도 켜지지 않는다", () => {
        for (const tab of NAV_TABS) {
            if (tab.href) expect(isTabActive(tab.href, "/analysis")).toBe(false);
        }
    });
});
