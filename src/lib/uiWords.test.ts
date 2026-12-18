import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/*
 * 화면에 보이는 말에 쓰지 않기로 한 낱말이 남지 않게 지킨다.
 * - '제품'(#440): 2026-12-09 사용자가 화면의 '제품'을 '굿즈'로 바꾸기로 정했다. 코드 이름(`product`)과 주소(`/product`)는 그대로 둔다.
 * - '자산', '맥북'(#531): 가진 물건의 값어치를 관리하는 앱이던 때의 말과 예시다. 지금은 가챠·굿즈를 모으는 앱이다.
 *
 * 소스에서 주석이 아닌 줄만 훑는다. 허용한 곳(ALLOWED) 말고는 걸리면 실패한다.
 * 개발자 시험 화면(src/app/dev)과 시험 파일은 사용자에게 보이지 않아 훑지 않는다.
 */

/** 쓰지 않는 낱말과, 걸렸을 때 보여 줄 안내 */
const WORDS: Record<string, string> = {
    제품: "화면에 보이는 '제품'은 '굿즈'로 씁니다(#440)",
    자산: "'자산'은 쓰지 않습니다. '굿즈', '금액'처럼 풀어 씁니다(#531)",
    맥북: "예시는 굿즈로 듭니다(#531)",
};

/** 허용하는 파일 — 이유를 함께 적는다. 이 목록은 늘리지 않고 줄이는 쪽으로만 쓴다 */
const ALLOWED: Record<string, string> = {
    "src/lib/api/mock.ts": "실제 서버가 돌려준 값을 옮긴 시험용 표본이다 — 화면 문구가 아니다",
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

describe("화면 문구의 말 (#440, #531)", () => {
    it("주석은 보지 않고 코드 줄만 본다", () => {
        expect(withoutComments(" * 제품 한 건")).toBe("");
        expect(withoutComments("// 제품 탭")).toBe("");
        expect(withoutComments("{/* 제품 정보 */}")).toBe("");
        expect(withoutComments('const a = "굿즈"; // 제품')).not.toContain("제품");
        expect(withoutComments('label="제품명"')).toContain("제품");
    });

    it.each(Object.entries(WORDS))("화면에 보이는 말에 '%s'이(가) 없다", (word, guide) => {
        const root = join(process.cwd(), "src");
        const hits: string[] = [];
        for (const file of sourceFiles(root)) {
            const rel = file.slice(process.cwd().length + 1);
            if (rel in ALLOWED) continue;
            readFileSync(file, "utf8")
                .split("\n")
                .forEach((line, index) => {
                    if (withoutComments(line).includes(word)) hits.push(`${rel}:${index + 1}  ${line.trim()}`);
                });
        }
        expect(hits, `${guide}:\n${hits.join("\n")}`).toEqual([]);
    });

    it("앱 설치 정보(manifest)에도 쓰지 않는다", () => {
        const manifest = readFileSync(join(process.cwd(), "public", "manifest.json"), "utf8");
        for (const word of Object.keys(WORDS)) expect(manifest, word).not.toContain(word);
    });
});
