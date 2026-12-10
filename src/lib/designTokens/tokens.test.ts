import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import config from "../../../tailwind.config";
import { COLOR_TOKENS, COLOR_TOKEN_NAMES, cssName, type ColorToken } from "./colors";
import { PAIRS, evaluate, failures } from "./pairs";

/*
 * 색 토큰을 지킨다(#390). 디자인 규칙 U2("색 값은 한 벌로 맞춘다")와 글자 대비(본문 4.5:1, 큰 글자·경계 3:1)를
 * 사람이 눈으로 확인하는 대신 이 시험이 확인한다.
 */

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

/** Tailwind 설정의 색을 `ink`, `ink-soft` 같은 이름으로 펴서 읽는다 */
function tailwindColors(): Record<string, string> {
    const colors = config.theme?.extend?.colors as Record<string, string | Record<string, string>>;
    const flat: Record<string, string> = {};
    for (const [name, value] of Object.entries(colors)) {
        if (typeof value === "string") flat[name] = value;
        else
            for (const [shade, hex] of Object.entries(value))
                flat[shade === "DEFAULT" ? name : `${name}-${shade}`] = hex;
    }
    return flat;
}

/** globals.css 의 `:root` 에 적힌 `--color-*` 변수 */
function rootVariables(): Record<string, string> {
    const block = /:root\s*\{([^}]*)\}/.exec(read("src/app/globals.css"))?.[1] ?? "";
    const found: Record<string, string> = {};
    for (const match of block.matchAll(/--color-([a-z0-9-]+):\s*([^;]+);/g)) found[match[1]] = match[2].trim();
    return found;
}

const rgbToHex = (channels: string) =>
    `#${channels
        .split(/\s+/)
        .map((value) => Number(value).toString(16).padStart(2, "0"))
        .join("")}`;

const hexOf = (token: ColorToken) => COLOR_TOKENS[token].toLowerCase();

describe("색 토큰은 세 곳이 같다 (U2)", () => {
    it("열 개이고 이름이 겹치지 않는다", () => {
        expect(COLOR_TOKEN_NAMES).toHaveLength(10);
        expect(new Set(COLOR_TOKEN_NAMES.map(cssName)).size).toBe(10);
    });

    it("tailwind.config.ts 의 색이 colors.ts 와 같다(볼터치는 앱 색이 바꾸는 변수라 따로 본다)", () => {
        const tailwind = tailwindColors();
        const names = COLOR_TOKEN_NAMES.map(cssName).sort();
        expect(Object.keys(tailwind).sort()).toEqual(names);
        for (const token of COLOR_TOKEN_NAMES) {
            if (token === "cheek") continue;
            expect(tailwind[cssName(token)].toLowerCase(), token).toBe(hexOf(token));
        }
        expect(tailwind.cheek).toContain("var(--color-cheek)");
    });

    it("globals.css 의 :root 가 colors.ts 와 같다", () => {
        // :root 에는 앱 색이 갈아 끼우는 변수(accent, cheek-2 …)도 있어서 열 개 이름만 본다
        const variables = rootVariables();
        for (const token of COLOR_TOKEN_NAMES) {
            const value = variables[cssName(token)];
            expect(value, `--color-${cssName(token)}`).toBeDefined();
            const hex = token === "cheek" ? rgbToHex(value) : value.toLowerCase();
            expect(hex, token).toBe(hexOf(token));
        }
    });

    it("주소창 위쪽 색과 앱 설치 정보의 바탕 색이 종이색(paper)과 같다", () => {
        const layout = read("src/app/layout.tsx");
        expect(/themeColor:\s*"(#[0-9a-fA-F]{6})"/.exec(layout)?.[1].toLowerCase()).toBe(hexOf("paper"));

        const manifest = JSON.parse(read("public/manifest.json")) as { background_color: string; theme_color: string };
        expect(manifest.background_color.toLowerCase()).toBe(hexOf("paper"));
        expect(manifest.theme_color.toLowerCase()).toBe(hexOf("paper"));
    });
});

describe("글자 대비 (#390)", () => {
    it("짝의 이름이 겹치지 않는다", () => {
        const ids = PAIRS.map((pair) => pair.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it("모든 글자·바탕 짝이 기준을 넘는다(본문 4.5:1, 큰 글자·경계 3:1)", () => {
        const failed = failures(evaluate(COLOR_TOKENS)).map(
            (result) => `${result.spec.id} ${result.ratio.toFixed(2)}:1 (필요 ${result.spec.need}:1)`,
        );
        expect(failed).toEqual([]);
    });

    it("옅은 선은 장식이라 기준에 못 미쳐도 미달로 세지 않는다", () => {
        const line = evaluate(COLOR_TOKENS).find((result) => result.spec.id === "line");
        expect(line?.pass).toBe(false);
        expect(failures(evaluate(COLOR_TOKENS)).some((result) => result.spec.id === "line")).toBe(false);
    });

    it("문서에 적어 둔 대안 B(분명히)도 모든 짝이 기준을 넘는다 — 바꿀 때 다시 확인할 필요가 없게", () => {
        const b: Record<ColorToken, string> = {
            paper: "#f6f2ea",
            cream: "#ebe6db",
            sand: "#dcd5c6",
            line: "#d2cbbd",
            stone: "#877f70",
            inkSoft: "#5e5951",
            inkMid: "#45413a",
            ink: "#34302b",
            cheek: "#f0c1b2",
            danger: "#b03f39",
        };
        expect(failures(evaluate(b)).map((result) => result.spec.id)).toEqual([]);
    });

    it("옛 색(순백 바탕, 옅은 회색 보조 글자, 옛 오류 색)은 이 검사에 걸린다", () => {
        // 새 색을 정하기 전의 값. 새 중간색 셋은 가장 가까운 옛 색으로 채웠다
        const before: Record<ColorToken, string> = {
            paper: "#ffffff",
            cream: "#f7f6f3",
            sand: "#f7f6f3",
            line: "#e9e7e2",
            stone: "#8b8680",
            inkSoft: "#8b8680",
            inkMid: "#1c1b19",
            ink: "#1c1b19",
            cheek: "#f0c1b2",
            danger: "#d0554e",
        };
        const failed = failures(evaluate(before)).map((result) => result.spec.id);
        expect(failed).toEqual(expect.arrayContaining(["soft", "soft-cream", "danger", "danger-cream", "danger-fill"]));
    });
});

/*
 * 옛 토큰 값이 화면 코드에 남지 않게 한다. 색은 클래스(`bg-paper`)나 colors.ts 로 쓰고 값을 따로 적지 않는다(U1).
 * 아래는 일부러 옛 값을 두는 곳이다 — 이 목록은 늘리지 않고 줄이는 쪽으로만 쓴다.
 */
const OLD_VALUES = ["#1c1b19", "#8b8680", "#e9e7e2", "#f7f6f3", "#d0554e"];

const ALLOWED: Record<string, string> = {
    "src/lib/nemo/geometry.ts": "캐릭터 그림의 색은 토큰이 아니다(U1의 예외)",
    "src/app/design-system/character/page.tsx": "캐릭터 그림과 그 색의 설명",
    "src/lib/cutout/render.ts": "만들어 저장하는 스티커 그림의 먹선 — 이미 저장된 그림과 맞춘다",
};

function sourceFiles(dir: string, found: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith("._")) continue;
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name !== "node_modules" && entry.name !== "dev") sourceFiles(path, found);
        } else if (/\.(tsx?|css)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
            found.push(path);
        }
    }
    return found;
}

describe("옛 색 값이 남지 않았다 (U1)", () => {
    it("화면 코드에 옛 토큰 값을 따로 적지 않는다", () => {
        const hits: string[] = [];
        for (const file of sourceFiles(join(root, "src"))) {
            const relative = file.slice(root.length + 1);
            if (relative in ALLOWED) continue;
            const text = readFileSync(file, "utf8").toLowerCase();
            for (const value of OLD_VALUES) if (text.includes(value)) hits.push(`${relative}: ${value}`);
        }
        expect(hits).toEqual([]);
    });
});
