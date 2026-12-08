import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { GACHA_CATEGORIES } from "@/lib/ai/goodsRecognition";

import { BENCH_CATEGORIES, benchManifestSchema, parseManifest } from "./manifest";

const ROOT = process.cwd();
const ASSETS = join(ROOT, "test-assets/cutout");

const base = {
    id: "acrylic-stand-1",
    image: "acrylic-stand-1.jpg",
    category: "아크릴 스탠드",
    tags: ["transparent"],
    source: { kind: "own" },
};
const manifestOf = (...items: object[]) => JSON.stringify({ version: 1, items });

describe("시험 사진 설명 파일 (#380)", () => {
    it("저장소에 있는 설명 파일이 형식에 맞다", () => {
        const text = readFileSync(join(ASSETS, "manifest.json"), "utf8");
        const result = parseManifest(text);

        expect(result.ok, result.ok ? "" : result.message).toBe(true);
        if (result.ok) expect(result.manifest.items.length).toBeGreaterThan(0);
    });

    it("카테고리는 굿즈 카테고리와 '그 밖'만 쓴다", () => {
        expect(BENCH_CATEGORIES).toEqual([...GACHA_CATEGORIES, "그 밖"]);
        expect(parseManifest(manifestOf({ ...base, category: "전자기기" })).ok).toBe(false);
        expect(parseManifest(manifestOf({ ...base, category: "그 밖" })).ok).toBe(true);
    });

    it("어려운 점은 정해진 이름만 쓴다", () => {
        expect(parseManifest(manifestOf({ ...base, tags: ["transparent", "thin-parts"] })).ok).toBe(true);
        expect(parseManifest(manifestOf({ ...base, tags: ["아크릴"] })).ok).toBe(false);
    });

    it("공개 사진은 주소·만든 사람·라이선스를 모두 적어야 한다", () => {
        const publicSource = {
            kind: "public",
            url: "https://commons.wikimedia.org/wiki/File:X.jpg",
            author: "홍길동",
            license: "CC BY 4.0",
        };

        expect(parseManifest(manifestOf({ ...base, source: publicSource })).ok).toBe(true);
        expect(parseManifest(manifestOf({ ...base, source: { ...publicSource, license: "" } })).ok).toBe(false);
        expect(parseManifest(manifestOf({ ...base, source: { kind: "public", url: publicSource.url } })).ok).toBe(
            false,
        );
        expect(parseManifest(manifestOf({ ...base, source: { ...publicSource, url: "not a url" } })).ok).toBe(false);
    });

    it("파일 이름에 폴더나 ..이 들어갈 수 없다", () => {
        for (const image of ["../secret.jpg", "a/b.jpg", "/etc/passwd", ".hidden.jpg", "a b.jpg"]) {
            expect(parseManifest(manifestOf({ ...base, image })).ok, image).toBe(false);
        }
        expect(parseManifest(manifestOf({ ...base, mask: "../x.png" })).ok).toBe(false);
    });

    it("id 와 사진 파일이 겹치면 알려 준다", () => {
        const twice = parseManifest(manifestOf(base, { ...base, image: "other.jpg" }));
        const sameFile = parseManifest(manifestOf(base, { ...base, id: "other-id" }));

        expect(twice).toMatchObject({ ok: false });
        expect(twice.ok ? "" : twice.message).toContain("id 가 겹쳐요");
        expect(sameFile.ok ? "" : sameFile.message).toContain("사진 파일이 겹쳐요");
    });

    it("JSON 이 아니거나 모양이 틀리면 한 줄로 알려 준다", () => {
        expect(parseManifest("{not json")).toEqual({
            ok: false,
            message: "설명 파일(manifest.json)이 JSON 이 아니에요",
        });
        expect(benchManifestSchema.safeParse({ version: 2, items: [] }).success).toBe(false);
    });
});

describe("시험 사진은 저장소에도 배포에도 들어가지 않는다 (#380, E4)", () => {
    it("사진과 정답 모양 폴더를 .gitignore 로 뺐다(폴더를 지키는 .gitkeep 만 남긴다)", () => {
        const ignore = readFileSync(join(ROOT, ".gitignore"), "utf8");

        for (const folder of ["images", "masks"]) {
            expect(ignore, folder).toContain(`/test-assets/cutout/${folder}/*`);
            expect(ignore, folder).toContain(`!/test-assets/cutout/${folder}/.gitkeep`);
        }
    });

    it("앱 코드와 public 은 시험 사진 폴더를 가리키지 않는다", () => {
        const offenders: string[] = [];
        const walk = (dir: string) => {
            for (const entry of readdirSync(dir, { withFileTypes: true })) {
                if (entry.name.startsWith("._") || entry.name === "node_modules") continue;
                const path = join(dir, entry.name);
                if (entry.isDirectory()) walk(path);
                else if (
                    /\.(ts|tsx|mjs|json)$/.test(entry.name) &&
                    readFileSync(path, "utf8").includes("test-assets")
                ) {
                    offenders.push(path.replace(`${ROOT}/`, ""));
                }
            }
        };
        walk(join(ROOT, "src"));
        if (existsSync(join(ROOT, "public"))) walk(join(ROOT, "public"));

        // 이 시험 화면의 소스(문서 글)와 이 테스트만 이름을 적을 수 있다
        const allowed = (path: string) => path.startsWith("src/app/dev/lab/380/");
        expect(offenders.filter((path) => !allowed(path))).toEqual([]);
        expect(existsSync(join(ROOT, "public/test-assets"))).toBe(false);
        expect(readFileSync(join(ROOT, "next.config.mjs"), "utf8")).not.toContain("test-assets");
    });
});
