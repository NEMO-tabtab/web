import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import config from "../../../tailwind.config";
import { cn } from "../cn";

/*
 * 글자 크기 단계를 지킨다(#98). 디자인 규칙 U3 — 글자 크기는 정해진 단계만 쓴다.
 * 표시 12px(`text-xs`), 보조 13px(`text-sub`), 본문 15px(`text-sm`), 입력 16px(`.field`). 12px보다 작은 글자는 없다.
 */

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

/** 로그인·회원가입·OAuth 화면은 다른 개발자가 맡고 있어 이번 정리(#98)에서 고치지 않았다. 그쪽 작업이 끝나면 지운다 */
const NOT_YET = ["src/app/login/", "src/app/signup/", "src/app/oauth/"];

function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.name.startsWith("._")) return [];
        if (entry.isDirectory()) return sourceFiles(path);
        return /\.(tsx?|css)$/.test(entry.name) && !entry.name.includes(".test.") ? [path] : [];
    });
}

describe("글자 크기 단계 (U3)", () => {
    it("단계의 값이 정한 대로다", () => {
        const sizes = config.theme?.extend?.fontSize as Record<string, [string, { lineHeight: string }]>;
        expect(sizes.xs[0]).toBe("12px");
        expect(sizes.sub[0]).toBe("13px");
        expect(sizes.sm[0]).toBe("15px");
    });

    it("화면 코드에 임의 크기(text-[13px] 같은 것)가 없다", () => {
        const found: string[] = [];
        for (const file of sourceFiles(join(root, "src"))) {
            if (NOT_YET.some((dir) => relative(root, file).startsWith(dir))) continue;
            const lines = readFileSync(file, "utf8").split("\n");
            lines.forEach((line, index) => {
                const match = line.match(/text-\[[0-9.]+(px|rem|em)\]/);
                if (match) found.push(`${relative(root, file)}:${index + 1} ${match[0]}`);
            });
        }
        expect(found, "tailwind.config.ts 의 단계(text-xs · text-sub · text-sm …)로 바꿔 주세요").toEqual([]);
    });

    it("입력 칸의 글자는 16px이다 — 더 작으면 아이폰이 칸을 누를 때 화면을 확대한다", () => {
        const field = read("src/app/globals.css").match(/\n\.field\s*\{([^}]*)\}/)?.[1] ?? "";
        expect(field).toMatch(/font-size:\s*16px/);
    });

    it("클래스를 합칠 때 보조 크기(text-sub)가 글자 색으로 오인되어 사라지지 않는다", () => {
        expect(cn("text-sub", "text-ink-soft")).toBe("text-sub text-ink-soft");
        expect(cn("text-sub", "text-sm")).toBe("text-sm");
        expect(cn("text-sm", "text-sub")).toBe("text-sub");
    });
});
