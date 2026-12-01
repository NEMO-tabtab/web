"use client";

import { useState } from "react";

import type { GoodsRegistration } from "@/lib/ai/goodsRecognition";
import { PHOTO_FILL_MESSAGES, recognizePhoto } from "@/lib/ai/photoFill";
import { newId } from "@/lib/db/products";
import { compressImage } from "@/lib/image";
import { QUICK_MAX } from "@/lib/quickAdd";

/** 화면에 올린 사진 한 장 = 물건 하나 */
export interface Draft {
    key: string;
    blob: Blob;
    name: string;
    /** AI 가 알아본 것(#279). 이름은 칸에 넣어 보여 주고, 카테고리·브랜드·메모는 기록할 때 함께 넣는다 */
    fill?: GoodsRegistration;
    /** AI 에게 물어본 결과 한 줄. 있으면 이미 물어본 사진이다 */
    aiNote?: string;
}

/** 이름 말고 함께 들어갈 것을 한 줄로 — 화면에 안 보이는 칸을 모르는 사이에 채우지 않게 적어 둔다 */
function fillNote(fill: GoodsRegistration): string {
    const parts = [
        fill.category && `카테고리 「${fill.category}」`,
        fill.brandName && `브랜드 「${fill.brandName}」`,
        fill.memoLine && "메모에 작품·캐릭터",
    ].filter(Boolean);
    return parts.length > 0 ? `AI가 채움: ${parts.join(", ")}` : "AI가 이름을 채웠어요";
}

/** 빠른 등록에 올린 사진들과, 그 사진에 하는 일(넣기·이름 적기·빼기·AI 에게 묻기) */
export function useQuickDrafts() {
    const [drafts, setDrafts] = useState<Draft[]>([]);
    /** 사진으로 이름 채우기(#279) — 물어보는 중이면 몇째인지, 끝나면 결과 한 줄 */
    const [asking, setAsking] = useState<{ progress: string | null; message: string | null }>({
        progress: null,
        message: null,
    });

    const room = QUICK_MAX - drafts.length;

    const addFiles = async (picked: File[]) => {
        const files = picked.slice(0, room);
        if (files.length === 0) return;
        // 휴대폰 원본 사진은 수 MB 라 줄여서 저장한다
        const blobs = await Promise.all(files.map(compressImage));
        setDrafts((prev) => [...prev, ...blobs.map((blob) => ({ key: newId(), blob, name: "" }))].slice(0, QUICK_MAX));
    };

    const rename = (key: string, name: string) =>
        setDrafts((prev) => prev.map((each) => (each.key === key ? { ...each, name } : each)));

    const remove = (keys: ReadonlySet<string>) => setDrafts((prev) => prev.filter((each) => !keys.has(each.key)));

    // 이름을 안 적었고 아직 물어보지 않은 사진만 묻는다
    const askable = drafts.filter((draft) => !draft.name.trim() && draft.aiNote === undefined);

    /**
     * 이름을 안 적은 사진을 차례로 AI 에게 물어 이름을 채운다(#279). 한 장씩 묻는다 — 무료 한도를 한꺼번에 쓰지 않게.
     * 물어보지 못하면(한도·오프라인) 거기서 멈추고, 남은 사진은 다시 눌러 이어서 물을 수 있다.
     */
    const ask = async () => {
        if (asking.progress !== null || askable.length === 0) return;
        const targets = askable;
        let found = 0;
        let stopped = false;
        for (const [index, target] of targets.entries()) {
            setAsking({ progress: `${index + 1}/${targets.length}`, message: null });
            const answer = await recognizePhoto(target.blob);
            if (answer.kind === "failed") {
                stopped = true;
                break;
            }
            if (answer.kind === "found") found += 1;
            setDrafts((prev) =>
                prev.map((each) => {
                    if (each.key !== target.key) return each;
                    if (answer.kind !== "found") return { ...each, aiNote: PHOTO_FILL_MESSAGES[answer.kind] };
                    // 기다리는 사이에 적은 이름은 그대로 둔다
                    return {
                        ...each,
                        name: each.name.trim() ? each.name : answer.fill.name,
                        fill: answer.fill,
                        aiNote: fillNote(answer.fill),
                    };
                }),
            );
        }
        const summary = found > 0 ? `${found}개를 알아봤어요. 틀릴 수 있으니 이름을 확인해 주세요.` : null;
        setAsking({
            progress: null,
            message: stopped
                ? [summary, PHOTO_FILL_MESSAGES.failed].filter(Boolean).join(" ")
                : (summary ?? "알아본 물건이 없어요. 이름은 직접 적어 주세요."),
        });
    };

    return { drafts, room, addFiles, rename, remove, ask, asking, askableCount: askable.length };
}
