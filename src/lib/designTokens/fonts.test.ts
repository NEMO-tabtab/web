import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import config from "../../../tailwind.config";

/*
 * 글꼴을 지킨다(#464, 디자인 규칙 U10). 제목은 개구, 그 밖은 나눔스퀘어라운드이고, 나눔스퀘어라운드는 밖의 주소가 아니라
 * 앱에 담은 파일에서 받아야 인터넷이 없어도 보인다.
 */

const root = process.cwd();
const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
const bodyFaces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)]
    .map((match) => match[1])
    .filter((face) => face.includes('"NanumSquareRound"'));

describe("글꼴", () => {
    it("본문은 나눔스퀘어라운드, 제목은 개구다", () => {
        const families = config.theme?.extend?.fontFamily as Record<string, string[]>;
        expect(families.sans[0]).toBe('"NanumSquareRound"');
        expect(families.display[0]).toBe("var(--font-hand)");
    });

    it("본문 글꼴의 보통·굵게를 앱에 담긴 파일에서 받는다", () => {
        const weights = bodyFaces.map((face) => /font-weight:\s*(\d+)/.exec(face)?.[1]).sort();
        expect(weights).toEqual(["400", "700"]);
        for (const face of bodyFaces) {
            const url = /url\("([^"]+)"\)/.exec(face)?.[1] ?? "";
            expect(url).toMatch(/^\/fonts\//);
            expect(existsSync(join(root, "public", url))).toBe(true);
        }
    });

    it("글꼴 파일 옆에 라이선스를 둔다 — OFL 은 글꼴을 담아 배포할 때 라이선스를 함께 넣어야 한다", () => {
        const license = readFileSync(join(root, "public/fonts/nanum-square-round/OFL.txt"), "utf8");
        expect(license).toContain("SIL OPEN FONT LICENSE");
        expect(license).toContain("NanumSquareRound");
    });
});
