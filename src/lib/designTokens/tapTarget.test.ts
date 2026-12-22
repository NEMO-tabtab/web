import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * 누르는 곳의 크기를 지킨다(#533). 디자인 규칙 U14 — 누를 수 있는 것은 44×44px 정사각형이 들어가게 한다.
 * 보이는 모양은 그대로 두고 `hit-44` 가 눌리는 곳만 넓힌다. 실제로 눌리는지는 브라우저에서 잰다(PR 본문).
 */
const root = join(__dirname, "../../..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("누르는 곳 44px (U14)", () => {
    it("hit-44 는 작은 쪽만 넓히고, 테두리가 한쪽에만 있어도 44px 이 들어간다", () => {
        const css = read("src/app/globals.css");
        const after = /\.hit-44::after\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
        expect(after).toMatch(/content:\s*""/);
        expect(after).toMatch(/position:\s*absolute/);
        for (const side of ["top", "bottom", "left", "right"]) {
            // 46px(=2×23) 을 목표로, 이미 넉넉한 쪽은 0 — 바깥으로만 나간다
            expect(after, side).toMatch(new RegExp(`${side}:\\s*min\\(0px,\\s*calc\\(50% - 23px\\)\\)`));
        }
        // position 은 레이어 안에 둬야 absolute·fixed 유틸리티가 이긴다
        expect(css).toMatch(/@layer components\s*\{\s*\.hit-44\s*\{\s*position:\s*relative;\s*\}\s*\}/);
    });

    it.each([
        ["src/components/common/Button.tsx", 1],
        ["src/components/common/Chip.tsx", 1],
        ["src/components/common/Tabs.tsx", 2],
        ["src/components/common/Checkbox.tsx", 1],
        ["src/components/common/RadioGroup.tsx", 1],
        ["src/components/common/PageShell.tsx", 1],
        ["src/components/common/Modal.tsx", 1],
        ["src/components/common/BottomNavigation.tsx", 1],
    ])("%s 에 hit-44 가 붙어 있다", (path, count) => {
        const found = read(path).match(/\bhit-44\b/g)?.length ?? 0;
        expect(found).toBeGreaterThanOrEqual(count);
    });
});
