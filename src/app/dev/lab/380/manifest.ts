import { z } from "zod";

import { GACHA_CATEGORIES } from "@/lib/ai/goodsRecognition";

/*
 * 시험 사진 설명 파일(`test-assets/cutout/manifest.json`)의 형식(#380). 사진과 정답 모양은 저장소에 올리지 않고
 * 이 설명만 올린다(docs/experiments.md 의 E4). 형식을 zod 로 검사하므로 사진이 없어도 테스트가 돈다.
 */

/** 시험 사진의 어려운 점. 이 이름이 설명 파일의 `tags` 에 들어간다 */
export const BENCH_TAGS = {
    transparent: "투명(아크릴·유리)",
    fuzzy: "털·보풀",
    glossy: "반짝임(금속·광택)",
    "thin-parts": "가는 부분(고리·체인·끈)",
    multiple: "여러 개가 같이 찍힘",
    "busy-background": "복잡한 배경",
    "dark-background": "어두운 배경",
    "plain-background": "단색에 가까운 배경",
    "in-hand": "손에 들고 찍음",
} as const;

export type BenchTag = keyof typeof BENCH_TAGS;
const TAG_KEYS = Object.keys(BENCH_TAGS) as [BenchTag, ...BenchTag[]];

/** 굿즈 카테고리에 맞는 것이 없는 사진 */
export const OTHER_CATEGORY = "그 밖";
export const BENCH_CATEGORIES = [...GACHA_CATEGORIES, OTHER_CATEGORY] as const;

/** 폴더 이름이나 `..` 이 섞일 수 없게 파일 이름만 받는다 */
const fileName = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "파일 이름은 영문·숫자와 . _ - 만 쓸 수 있어요");

const source = z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("own") }),
    z.object({
        kind: z.literal("public"),
        url: z.url(),
        author: z.string().min(1),
        license: z.string().min(1),
    }),
]);

export const benchItemSchema = z.object({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id 는 영문 소문자·숫자와 - 만 쓸 수 있어요"),
    image: fileName,
    /** 정답 모양(흰색이 물건인 PNG). 없으면 점수를 내지 않는다 */
    mask: fileName.optional(),
    category: z.enum(BENCH_CATEGORIES),
    tags: z.array(z.enum(TAG_KEYS)).default([]),
    source,
    note: z.string().optional(),
});

export const benchManifestSchema = z
    .object({ version: z.literal(1), items: z.array(benchItemSchema) })
    .superRefine((manifest, context) => {
        const seen = { id: new Set<string>(), image: new Set<string>() };
        manifest.items.forEach((item, index) => {
            if (seen.id.has(item.id))
                context.addIssue({ code: "custom", message: `id 가 겹쳐요: ${item.id}`, path: ["items", index, "id"] });
            if (seen.image.has(item.image)) {
                context.addIssue({
                    code: "custom",
                    message: `사진 파일이 겹쳐요: ${item.image}`,
                    path: ["items", index, "image"],
                });
            }
            seen.id.add(item.id);
            seen.image.add(item.image);
        });
    });

export type BenchItem = z.infer<typeof benchItemSchema>;
export type BenchManifest = z.infer<typeof benchManifestSchema>;

/** 읽은 글자를 설명 파일로 바꾼다. 형식이 틀리면 무엇이 틀렸는지 한 줄로 돌려준다 */
export function parseManifest(text: string): { ok: true; manifest: BenchManifest } | { ok: false; message: string } {
    let json: unknown;
    try {
        json = JSON.parse(text);
    } catch {
        return { ok: false, message: "설명 파일(manifest.json)이 JSON 이 아니에요" };
    }
    const result = benchManifestSchema.safeParse(json);
    if (result.success) return { ok: true, manifest: result.data };
    const first = result.error.issues[0];
    return { ok: false, message: `설명 파일 형식이 틀려요 (${first.path.join(".") || "맨 위"}: ${first.message})` };
}
