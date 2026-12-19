import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/*
 * 줄바꿈을 지킨다(#532). 디자인 규칙 U13 — 한글은 띄어쓰기에서 줄을 바꾸고, 한 줄이어야 하는 부품은 한 줄에 둔다.
 * 한 줄만 빠져도 화면 전체에서 "없 / 어요"처럼 낱말 가운데가 꺾이거나, 버튼 글이 두 줄이 되어 버튼 밖으로 삐져나온다.
 */

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

/** CSS에서 선택자 하나의 선언 덩어리를 꺼낸다 */
function block(css: string, selector: string): string {
    const match = css.match(new RegExp(`(^|\\n)${selector}\\s*\\{([^}]*)\\}`));
    return match?.[2] ?? "";
}

describe("한글 줄바꿈 (U13)", () => {
    it("화면 전체가 낱말 단위로 줄을 바꾸고, 띄어쓰기 없는 긴 글은 칸 안에서 끊는다", () => {
        const body = block(read("src/app/globals.css"), "body");
        expect(body).toMatch(/word-break:\s*keep-all/);
        expect(body).toMatch(/overflow-wrap:\s*anywhere/);
    });

    it.each(["Button", "Chip", "Badge", "Tabs"])("%s는 글을 한 줄에 둔다", (name) => {
        expect(read(`src/components/common/${name}.tsx`)).toContain("whitespace-nowrap");
    });

    it.each(["Chip", "Badge"])("%s는 사용자가 적은 긴 이름을 말줄임표로 줄인다", (name) => {
        const source = read(`src/components/common/${name}.tsx`);
        expect(source).toContain("max-w-full");
        expect(source).toContain("oneLine(children)");
    });
});
