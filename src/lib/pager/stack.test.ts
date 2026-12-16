import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { STAGE_HEIGHT, cardSize, pagePx, poseToCss, stackPose } from "./stack";

const PHONE = { width: 358, height: STAGE_HEIGHT };
const DESKTOP = { width: 1248, height: STAGE_HEIGHT };

describe("카드 크기와 넘기는 거리", () => {
    it("휴대폰에서는 상자 너비의 80%이고, 한 장을 넘기는 거리는 상자 너비의 60% 안팎이다", () => {
        expect(cardSize(PHONE)).toEqual({ width: 286, height: STAGE_HEIGHT - 40 });
        expect(pagePx(PHONE)).toBeGreaterThan(PHONE.width * 0.58);
        expect(pagePx(PHONE)).toBeLessThan(PHONE.width * 0.62);
    });

    it("넓은 화면에서는 카드가 옆으로 길어지지 않고, 넘기는 거리도 카드를 따라간다", () => {
        const size = cardSize(DESKTOP);
        expect(size.width).toBe(440);
        expect(pagePx(DESKTOP)).toBe(330);
    });

    it("카드와 넘기는 거리가 상자 안에 들어간다", () => {
        for (const box of [PHONE, DESKTOP, { width: 320, height: STAGE_HEIGHT }]) {
            const size = cardSize(box);
            expect(size.width).toBeGreaterThan(0);
            expect(size.width).toBeLessThanOrEqual(box.width);
            expect(size.height).toBeGreaterThan(0);
            expect(size.height).toBeLessThanOrEqual(box.height);
            expect(pagePx(box)).toBeGreaterThan(0);
        }
    });
});

describe("stackPose", () => {
    it("맨 위 카드는 제자리에서 또렷하게 보인다", () => {
        const pose = stackPose(0, PHONE);
        expect(pose.visible).toBe(true);
        expect(pose.x).toBeCloseTo(0);
        expect(pose.y).toBeCloseTo(0);
        expect(pose.opacity).toBe(1);
        expect(pose.scale).toBe(1);
    });

    it("맨 위 카드가 뒤에 쌓인 카드보다 위에 있다", () => {
        const top = stackPose(0, PHONE);
        for (const d of [0.5, 1, 2]) {
            const other = stackPose(d, PHONE);
            if (other.visible) expect(top.zIndex, `d=${d}`).toBeGreaterThanOrEqual(other.zIndex);
        }
    });

    it("멀리 떨어진 카드는 그리지 않는다", () => {
        expect(stackPose(8, PHONE).visible).toBe(false);
        expect(stackPose(-8, PHONE).visible).toBe(false);
    });

    it("뒤 카드는 조금 아래에서 작게 비치고, 넘긴 카드는 왼쪽으로 나간다", () => {
        expect(stackPose(1, PHONE).y).toBeGreaterThan(0);
        expect(stackPose(1, PHONE).scale).toBeLessThan(1);
        expect(stackPose(2, PHONE).y).toBeGreaterThan(stackPose(1, PHONE).y);
        expect(stackPose(-1, PHONE).x).toBeLessThan(0);
    });

    it("넘겨 보낸 카드는 기울어진 모서리까지 상자 밖으로 나가고 흐려진다", () => {
        for (const box of [PHONE, DESKTOP]) {
            const gone = stackPose(-1, box);
            const size = cardSize(box);
            // 카드의 오른쪽 끝(상자 가운데 + 옮긴 거리 + 카드 반쪽)에, 기울어서 아래 모서리가 오른쪽으로 되돌아 들어오는 만큼을 더해도
            // 상자의 왼쪽 끝을 넘는다
            const tilt = (size.height / 2) * Math.sin((Math.abs(gone.rotate) * Math.PI) / 180);
            expect(box.width / 2 + gone.x + size.width / 2 + tilt).toBeLessThan(0);
            expect(gone.opacity).toBeLessThan(0.5);
        }
    });

    it("값이 늘 유한하고 투명도가 0~1 안이다", () => {
        for (let d = -3; d <= 4; d += 0.25) {
            const pose = stackPose(d, PHONE);
            for (const value of [pose.x, pose.y, pose.scale, pose.rotate, pose.opacity]) {
                expect(Number.isFinite(value), `d=${d}`).toBe(true);
            }
            expect(pose.opacity).toBeGreaterThanOrEqual(0);
            expect(pose.opacity).toBeLessThanOrEqual(1);
        }
    });
});

describe("poseToCss", () => {
    const pose = { x: 12.345, y: 0, scale: 0.9, rotate: 1, opacity: 0.55, zIndex: 40, visible: true };

    it("늘어남이 없으면 크기 그대로다", () => {
        const css = poseToCss(pose, 0);
        expect(css.transform).toContain("translate3d(12.35px, 0px, 0)");
        expect(css.transform).toContain("scale(0.9, 0.9)");
        expect(css.opacity).toBe("0.55");
        expect(css.visibility).toBe("visible");
        expect(css.zIndex).toBe("40");
    });

    it("넘기는 방향(가로)은 늘고 세로는 줄어든다", () => {
        expect(poseToCss(pose, 0.1).transform).toContain("scale(0.99, 0.85)");
    });

    it("보이지 않는 자세는 숨긴다", () => {
        expect(poseToCss({ ...pose, visible: false }, 0).visibility).toBe("hidden");
    });
});

/*
 * 카드의 z-index 는 무대 안에서만 통해야 한다(#528, 디자인 규칙 U12).
 * 무대가 가두지 않으면 카드가 하단 메뉴 위에 그려져 메뉴가 눌리지 않는다 — 화면을 띄워 보지 않고는 놓치기 쉬워 소스로 지킨다.
 */
describe("카드의 쌓임 순서를 무대 안에 가둔다 (#528)", () => {
    const root = join(process.cwd(), "src");
    const read = (path: string) => readFileSync(path, "utf8");

    /** 소스 파일을 모은다(시험 파일과 `._` 리소스 포크는 뺀다) */
    function sourceFiles(dir: string, found: string[] = []): string[] {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            if (entry.name.startsWith("._") || entry.name === "node_modules") continue;
            const path = join(dir, entry.name);
            if (entry.isDirectory()) sourceFiles(path, found);
            else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) found.push(path);
        }
        return found;
    }

    it("카드의 z-index 는 하단 메뉴(z-40)보다 크다 — 그래서 무대가 가둬야 한다", () => {
        expect(read(join(root, "components/common/BottomNavigation.tsx"))).toMatch(/\bz-40\b/);
        for (const d of [-1, 0, 1, 2, 3]) expect(stackPose(d, PHONE).zIndex, `d=${d}`).toBeGreaterThan(40);
    });

    it("쌓인 카드를 그리는 화면은 무대에 isolate 를 건다", () => {
        const screens = sourceFiles(root).filter((path) => /from "@\/lib\/pager\/useStackPager"/.test(read(path)));
        expect(screens.length).toBeGreaterThan(0);
        for (const path of screens) {
            const stage = read(path).match(/ref=\{stageRef\}[\s\S]*?className="([^"]*)"/);
            const classes = (stage?.[1] ?? "").split(/\s+/);
            expect(classes, `${path}: 무대(ref={stageRef})에 isolate 가 없다`).toContain("isolate");
        }
    });
});
