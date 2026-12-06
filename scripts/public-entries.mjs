// 서비스 워커가 설치할 때 미리 받아 둘 public/ 의 파일 목록을 만든다(next.config.mjs 가 쓴다).
//
// `additionalPrecacheEntries` 를 직접 주면 Serwist 가 public/ 을 훑지 않는다. 그래서 같은 일을 여기서 한다.
// 외장 드라이브에서 생기는 `._*`, 서비스 워커 산출물, `.well-known` 은 뺀다.
//
// `heavyDirs`(누끼 모델과 실행 파일 같은 큰 파일 폴더)는 통째로 뺀다. 단 모델 목록(src/lib/models/registry.json)에서
// 받는 방식이 `install`(설치 때 함께 받기)인 파일은 `keep` 으로 받아 그 폴더 안에서도 넣는다(#340).
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * @param {object} [options]
 * @param {string} [options.dir] 훑을 폴더
 * @param {string} [options.base] 주소 앞부분
 * @param {ReadonlySet<string>} [options.heavyDirs] 통째로 빼는 폴더의 주소(예: "/models")
 * @param {ReadonlySet<string>} [options.keep] 빼는 폴더 안에서도 넣을 파일의 주소
 * @param {boolean} [options.inHeavy] 지금 빼는 폴더 안인가(안에서 다시 부를 때 쓴다)
 */
export function publicEntries({
    dir = "public",
    base = "",
    heavyDirs = new Set(),
    keep = new Set(),
    inHeavy = false,
} = {}) {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        if (entry.name.startsWith(".")) return [];
        if (/^(sw\.js|swe-worker-.*|workbox-.*)$/.test(entry.name)) return [];
        const full = path.join(dir, entry.name);
        const url = `${base}/${entry.name}`;
        if (entry.isDirectory()) {
            return publicEntries({ dir: full, base: url, heavyDirs, keep, inHeavy: inHeavy || heavyDirs.has(url) });
        }
        if (inHeavy && !keep.has(url)) return [];
        return [{ url, revision: createHash("md5").update(readFileSync(full)).digest("hex") }];
    });
}

/** 모델 목록에서 설치 때 함께 받을 파일의 주소 */
export function installUrls(registryPath = "src/lib/models/registry.json") {
    const { assets } = JSON.parse(readFileSync(registryPath, "utf8"));
    return new Set(
        assets.filter((asset) => asset.delivery === "install").flatMap((asset) => asset.files.map((file) => file.url)),
    );
}
