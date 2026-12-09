import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/*
 * 화면에 보이는 말에 '제품'이 남지 않게 지킨다(#440).
 * 2026-12-09 사용자가 화면의 '제품'을 '굿즈'로 바꾸기로 정했다. 코드 이름(`product`)과 주소(`/product`)는 그대로 둔다.
 *
 * 소스에서 주석이 아닌 줄만 훑는다. 허용한 곳(ALLOWED) 말고는 걸리면 실패한다.
 * 개발자 시험 화면(src/app/dev)과 시험 파일은 사용자에게 보이지 않아 훑지 않는다.
 */

const WORD = "제품";

/** 허용하는 파일 — 이유를 함께 적는다. 이 목록은 늘리지 않고 줄이는 쪽으로만 쓴다 */
const ALLOWED: Record<string, string> = {
    // 하단 메뉴의 이름은 PR #429 가 한 곳(navTabs)으로 모으며 '굿즈'로 바꾼다. 그 PR 이 머지되면 두 줄을 지운다
    "src/components/common/BottomNavigation.tsx": "하단 메뉴 이름(#429에서 바뀜)",
    "src/app/design-system/navigation/page.tsx": "하단 메뉴 예시(#429에서 바뀜)",
};

const SKIP_DIRS = new Set(["node_modules", "dev"]);

/** 소스 파일을 모은다(시험 파일과 `._` 리소스 포크는 뺀다) */
function sourceFiles(dir: string, found: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith("._")) continue;
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
            if (!SKIP_DIRS.has(entry.name)) sourceFiles(path, found);
        } else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
            found.push(path);
        }
    }
    return found;
}

/** 한 줄에서 주석을 걷어 낸 코드. 주석만 있는 줄은 빈 글자가 된다 */
function withoutComments(line: string): string {
    const trimmed = line.trim();
    if (/^(\/\/|\/\*|\*|\{\/\*)/.test(trimmed)) return "";
    return line
        .replace(/\{\/\*.*?\*\/\}/g, "")
        .replace(/\/\*.*?\*\//g, "")
        .replace(/\s\/\/\s.*$/, "");
}

describe("화면 문구의 말 (#440)", () => {
    it("주석은 보지 않고 코드 줄만 본다", () => {
        expect(withoutComments(" * 제품 한 건")).toBe("");
        expect(withoutComments("// 제품 탭")).toBe("");
        expect(withoutComments("{/* 제품 정보 */}")).toBe("");
        expect(withoutComments('const a = "굿즈"; // 제품')).not.toContain(WORD);
        expect(withoutComments('label="제품명"')).toContain(WORD);
    });

    it("화면에 보이는 말에 '제품'이 없다 — 굿즈로 쓴다", () => {
        const root = join(process.cwd(), "src");
        const hits: string[] = [];
        for (const file of sourceFiles(root)) {
            const rel = file.slice(process.cwd().length + 1);
            if (rel in ALLOWED) continue;
            readFileSync(file, "utf8")
                .split("\n")
                .forEach((line, index) => {
                    if (withoutComments(line).includes(WORD)) hits.push(`${rel}:${index + 1}  ${line.trim()}`);
                });
        }
        expect(hits, `화면에 보이는 '제품'은 '굿즈'로 씁니다(#440):\n${hits.join("\n")}`).toEqual([]);
    });
});
