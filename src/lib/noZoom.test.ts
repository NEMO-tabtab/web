import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * 화면 확대·축소를 막기로 했다(#556). 설정이 한 곳이라도 빠지면 어떤 기기에서는 다시 확대된다 —
 * 세 곳을 함께 지킨다.
 */
const root = join(__dirname, "../..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("화면 확대·축소 막기 (#556)", () => {
    it("화면 설정이 확대를 막는다", () => {
        const layout = read("src/app/layout.tsx");
        const viewport = /export const viewport: Viewport = \{([\s\S]*?)\n\};/.exec(layout)?.[1] ?? "";
        expect(viewport).toMatch(/maximumScale:\s*1\b/);
        expect(viewport).toMatch(/userScalable:\s*false/);
    });

    it("두 번 눌러 확대를 막는다", () => {
        const css = read("src/app/globals.css");
        const html = /(?:^|\n)html\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
        expect(html).toMatch(/touch-action:\s*manipulation/);
    });

    it("아이폰의 두 손가락 확대를 막는 부품이 앱 전체에 걸려 있다", () => {
        const layout = read("src/app/layout.tsx");
        expect(layout).toMatch(/<NoPinchZoom\s*\/>/);
        const component = read("src/app/components/NoPinchZoom.tsx");
        expect(component).toContain('"gesturestart"');
        expect(component).toContain("preventDefault");
    });
});
