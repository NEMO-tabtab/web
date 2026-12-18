import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/*
 * 화면 코드가 브라우저의 기본 창(alert·confirm·prompt)을 쓰지 않게 지킨다(#99).
 *
 * 기본 창은 앱의 모양과 다르고, 설치한 앱에서는 주소가 함께 보이며, 다음에 할 일을 담지 못한다.
 * 알릴 것은 화면 안의 글(`role="alert"`)이나 알림(`showToast`)으로, 물을 것은 `Modal`로 한다.
 *
 * 소스에서 주석이 아닌 줄만 훑는다. 허용한 곳(ALLOWED) 말고는 걸리면 실패한다.
 * 개발자 시험 화면(src/app/dev)과 시험 파일은 사용자에게 보이지 않아 훑지 않는다.
 */

/** `alert(`, `window.confirm(` 처럼 부르는 곳. `dialog.confirm(`·`setConfirm(` 처럼 다른 것의 일부는 아니다 */
const NATIVE_DIALOG = /(^|[^.\w$])(?:(?:window|globalThis|self)\.)?(alert|confirm|prompt)\s*\(/;

/** 허용하는 파일 — 이유를 함께 적는다. 이 목록은 늘리지 않고 줄이는 쪽으로만 쓴다 */
const ALLOWED: Record<string, string> = {
    "src/app/login/page.tsx": "로그인 화면은 다른 담당자가 고치는 중이다 — 남은 일은 #99",
    "src/app/oauth/[pages]/page.tsx": "소셜 로그인 처리 화면 — 위와 같다",
    "src/lib/barcode/useBarcodeCamera.ts":
        "`confirm`은 판독 결과를 거듭 확인하는 이 파일의 함수 이름이다(브라우저 창이 아니다)",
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

describe("브라우저의 기본 창을 쓰지 않는다 (#99)", () => {
    it("부르는 곳만 잡고, 이름이 비슷한 것은 잡지 않는다", () => {
        expect(NATIVE_DIALOG.test('alert("실패")')).toBe(true);
        expect(NATIVE_DIALOG.test("    alert(`굿즈 등록에 실패했습니다.`);")).toBe(true);
        expect(NATIVE_DIALOG.test("if (!window.confirm(text)) return;")).toBe(true);
        expect(NATIVE_DIALOG.test("const name = prompt('이름');")).toBe(true);

        expect(NATIVE_DIALOG.test("setConfirm(true)")).toBe(false);
        expect(NATIVE_DIALOG.test("dialog.confirm(text)")).toBe(false);
        expect(NATIVE_DIALOG.test('role="alert"')).toBe(false);
        expect(NATIVE_DIALOG.test("const [confirmDelete, setConfirmDelete] = useState(false);")).toBe(false);
        expect(NATIVE_DIALOG.test(withoutComments("// alert(1) 을 쓰지 않는다"))).toBe(false);
    });

    it("화면 코드에 alert·confirm·prompt가 없다", () => {
        const root = join(process.cwd(), "src");
        const hits: string[] = [];
        for (const file of sourceFiles(root)) {
            const rel = file.slice(process.cwd().length + 1);
            if (rel in ALLOWED) continue;
            readFileSync(file, "utf8")
                .split("\n")
                .forEach((line, index) => {
                    if (NATIVE_DIALOG.test(withoutComments(line))) hits.push(`${rel}:${index + 1}  ${line.trim()}`);
                });
        }
        expect(
            hits,
            `브라우저의 기본 창 대신 화면 안의 글이나 showToast, Modal을 씁니다(#99):\n${hits.join("\n")}`,
        ).toEqual([]);
    });
});
