"use client";

import { useEffect, useState } from "react";

import type { GoodsRegistration } from "@/lib/ai/goodsRecognition";
import { PHOTO_FILL_MESSAGES, recognizePhoto, type PhotoAnswer } from "@/lib/ai/photoFill";
import { isCutterReady } from "@/lib/cutout/engine";
import type { InboxSnapshot } from "@/lib/db/hooks";
import { modifyInboxItem, removeInboxItems, updateInboxItem, withBarcodeInfo, type InboxItem } from "@/lib/db/inbox";
import { cutAndCountInboxPhoto, needsCut } from "@/lib/inbox/cutouts";
import { intakePhotos, readPendingIntake, subscribeIntake } from "@/lib/inbox/intake";
import { replaceInboxItem } from "@/lib/inbox/split";
import { findWarnings } from "@/lib/inbox/warnings";
import { AI_PER_PRESS, QUICK_MAX } from "@/lib/quickAdd";

/** 대기 중인 사진 한 장 = 물건 하나 */
export type Draft = InboxItem;

/** 이름 말고 함께 들어갈 것을 한 줄로 — 화면에 안 보이는 칸을 모르는 사이에 채우지 않게 적어 둔다 */
function fillNote(fill: GoodsRegistration): string {
    const parts = [
        fill.category && `카테고리 「${fill.category}」`,
        fill.brandName && `브랜드 「${fill.brandName}」`,
        fill.barcode && `바코드 「${fill.barcode}」`,
        fill.status && "상태 「미개봉」",
        fill.memoLine && (fill.memoLine.includes("원문:") ? "메모에 작품·캐릭터·원문" : "메모에 작품·캐릭터"),
    ].filter(Boolean);
    if (parts.length > 0) return `AI가 채움: ${parts.join(", ")}`;
    return fill.name ? "AI가 이름을 채웠어요" : "AI가 알아본 것이 없어요";
}

/** AI 의 답을 항목에 넣는다. 기다리는 사이에 적은 이름은 그대로 둔다 */
function withAiAnswer(item: Draft, answer: Exclude<PhotoAnswer, { kind: "failed" | "login" }>): Partial<Draft> {
    if (answer.kind !== "found") return { aiNote: PHOTO_FILL_MESSAGES[answer.kind] };
    return {
        // 바코드만 알아본 경우처럼 이름을 만들지 못했으면 이름 칸은 비워 둔다
        ...(!item.name.trim() && answer.fill.name && { name: answer.fill.name, autoName: answer.fill.name }),
        fill: answer.fill,
        aiNote: fillNote(answer.fill),
    };
}

/** 화면을 벗어났다 돌아와도 같은 사진을 두 번 묻지 않게 */
let askInFlight = false;

/**
 * checking = 확인 중, ask = 도구를 받은 적이 없어 눌러야 받는다(0010), on = 저절로 오린다, failed = 도구를 못 받았다
 */
export type CutterPhase = "checking" | "ask" | "on" | "failed";

/** 읽어 온 것과 화면에 있는 것을 합친다. 같은 사진은 화면 쪽(더 새것)을 남긴다 */
function merge(stored: Draft[], shown: Draft[]): Draft[] {
    const byId = new Map([...stored, ...shown].map((draft) => [draft.id, draft]));
    return [...byId.values()].sort((a, b) => a.addedAt - b.addedAt);
}

/**
 * 빠른 등록의 대기 중인 사진들과, 그 사진에 하는 일(넣기·이름 적기·빼기·AI 에게 묻기).
 * 화면에 보이는 것은 여기 상태이고, 바뀔 때마다 대기함에도 적는다 — 이름 칸을 저장소에 바로 묶으면
 * 저장이 돌아오는 사이에 한글 조합이 깨질 수 있다.
 */
export function useQuickDrafts(stored: InboxSnapshot | undefined) {
    const [drafts, setDrafts] = useState<Draft[]>([]);
    const [pending, setPending] = useState(readPendingIntake);
    /** 기기에 남기지 못한 사진이 있다 */
    const [unsaved, setUnsaved] = useState(false);
    /** 사진으로 이름 채우기(#279) — 물어보는 중이면 몇째인지, 끝나면 결과 한 줄 */
    const [asking, setAsking] = useState<{ progress: string | null; message: string | null }>({
        progress: null,
        message: null,
    });

    useEffect(() => {
        setPending(readPendingIntake());
        return subscribeIntake((event) => {
            setPending(readPendingIntake());
            if (event.kind === "added") {
                setDrafts((prev) => merge(prev, [event.item]));
                if (!event.stored) setUnsaved(true);
            }
            // 대기함에는 이미 적혔다 — 화면도 그 사이에 적은 이름은 두고 빈 칸만 채운다
            if (event.kind === "found") {
                setDrafts((prev) =>
                    prev.map((each) =>
                        each.id === event.id ? { ...each, ...withBarcodeInfo(each, event.info) } : each,
                    ),
                );
            }
        });
    }, []);

    useEffect(() => {
        if (stored) setDrafts((prev) => merge(stored.items, prev));
    }, [stored]);

    /** 이미 있는 것 같다는 말. 이름을 적을 때마다 다시 찾지 않게, 해시·바코드가 바뀔 때만 본다 */
    const [warnings, setWarnings] = useState<Record<string, string[]>>({});
    const checked = JSON.stringify(drafts.map(({ id, hash, barcode }) => ({ id, hash, barcode })));
    useEffect(() => {
        let alive = true;
        findWarnings(JSON.parse(checked))
            .then((found) => {
                if (alive) setWarnings(found);
            })
            // 알림은 도우미다 — 저장소를 못 읽으면 알리지 않을 뿐이다
            .catch(() => {});
        return () => {
            alive = false;
        };
    }, [checked]);

    /** 오리면서 알아본, 한 사진에 물건이 여럿이라는 것(#495). 사진 id → 찾은 물건 수. 기기에는 적지 않는다 */
    const [goods, setGoods] = useState<Record<string, number>>({});

    const [cutter, setCutter] = useState<CutterPhase>("checking");
    useEffect(() => {
        let alive = true;
        void isCutterReady().then((ready) => {
            if (alive) setCutter(ready ? "on" : "ask");
        });
        return () => {
            alive = false;
        };
    }, []);

    // 한 장씩 오린다 — 하나가 끝나면 상태가 바뀌어 다음 것을 집는다. 화면을 벗어나면 남은 것은 다음에 오린다
    const uncutNext = drafts.find(needsCut);
    const nextId = cutter === "on" ? uncutNext?.id : undefined;
    const nextPhoto = cutter === "on" ? uncutNext?.photo : undefined;
    useEffect(() => {
        if (!nextId || !nextPhoto) return;
        let alive = true;
        cutAndCountInboxPhoto(nextPhoto)
            .then(({ change, goods: count }) => {
                // 그 사이에 뺀 항목이면 대기함은 아무것도 바꾸지 않는다
                void updateInboxItem(nextId, change).catch(() => {});
                if (alive) {
                    setDrafts((prev) => prev.map((each) => (each.id === nextId ? { ...each, ...change } : each)));
                    if (count >= 2) setGoods((prev) => ({ ...prev, [nextId]: count }));
                }
            })
            .catch(() => {
                if (alive) setCutter("failed");
            });
        return () => {
            alive = false;
        };
    }, [nextId, nextPhoto]);

    const room = Math.max(0, QUICK_MAX - drafts.length - pending);

    const addFiles = (picked: File[]) => intakePhotos(picked.slice(0, room));

    /** 화면과 대기함을 함께 고친다 */
    const patch = (id: string, change: Partial<Draft>) => {
        setDrafts((prev) => prev.map((each) => (each.id === id ? { ...each, ...change } : each)));
        // 적지 못해도 화면의 값은 그대로 쓸 수 있다
        void updateInboxItem(id, change).catch(() => setUnsaved(true));
    };

    /**
     * 한 사진을 물건마다의 사진들로 바꾼다(#495). 대기함에 먼저 적고(한 번의 쓰기), 성공하면 화면도 바꾼다.
     * 적지 못하면 던진다 — 부르는 창이 알린다.
     */
    const splitDraft = async (source: Draft, items: Draft[]) => {
        await replaceInboxItem(source.id, items);
        setDrafts((prev) =>
            merge(
                prev.filter((each) => each.id !== source.id),
                items,
            ),
        );
        setGoods((prev) => {
            const next = { ...prev };
            delete next[source.id];
            return next;
        });
    };

    const remove = (ids: ReadonlySet<string>) => {
        setDrafts((prev) => prev.filter((each) => !ids.has(each.id)));
        void removeInboxItems([...ids]).catch(() => setUnsaved(true));
    };

    // 이름을 안 적었고 아직 물어보지 않은 사진만 묻는다. 남기지 않기로 한 사진은 보내지 않는다
    const askable = drafts.filter(
        (draft) => !draft.name.trim() && draft.aiNote === undefined && draft.keepPhoto !== false,
    );

    /**
     * 이름을 안 적은 사진을 차례로 AI 에게 물어 이름을 채운다(#279). 한 장씩, 한 번 누를 때 12장까지 묻는다(0011) —
     * 무료 한도를 한꺼번에 쓰지 않게. 물어보지 못하면(한도·오프라인) 거기서 멈추고, 남은 사진은 다시 눌러 이어서 물을 수 있다.
     */
    const ask = async () => {
        if (asking.progress !== null || askable.length === 0) return;
        if (askInFlight) {
            setAsking({ progress: null, message: "앞서 누른 것을 아직 물어보고 있어요. 잠시 뒤에 다시 열어 주세요." });
            return;
        }
        askInFlight = true;
        const targets = askable.slice(0, AI_PER_PRESS);
        /** 이름까지 알아본 사진 수 / 종류나 원문만 알아본 사진 수(#501) */
        let named = 0;
        let partial = 0;
        /** 더 묻지 못하고 멈춘 까닭 — 물어보지 못했거나(failed), 로그인하지 않았다(login) */
        let stopped: "failed" | "login" | null = null;
        try {
            for (const [index, target] of targets.entries()) {
                setAsking({ progress: `${index + 1}/${targets.length}`, message: null });
                // 이미 오려 둔 모양이 있으면 다시 오리지 않는다
                const answer = await recognizePhoto(target.photo, target.mask);
                if (answer.kind === "failed" || answer.kind === "login") {
                    stopped = answer.kind;
                    break;
                }
                if (answer.kind === "found") {
                    if (answer.fill.name) named += 1;
                    else partial += 1;
                }
                // 화면을 벗어나면 화면 상태는 버려진다 — 답은 대기함에 따로 적는다
                void modifyInboxItem(target.id, (item) => withAiAnswer(item, answer)).catch(() => setUnsaved(true));
                setDrafts((prev) =>
                    prev.map((each) => (each.id === target.id ? { ...each, ...withAiAnswer(each, answer) } : each)),
                );
            }
        } finally {
            askInFlight = false;
        }
        const summary =
            named > 0
                ? `${named}개를 알아봤어요. 틀릴 수 있으니 이름을 확인해 주세요.`
                : partial > 0
                  ? "이름은 알아보지 못했어요. 종류나 원문만 채웠어요."
                  : null;
        setAsking({
            progress: null,
            message: stopped
                ? [summary, PHOTO_FILL_MESSAGES[stopped]].filter(Boolean).join(" ")
                : (summary ?? "알아본 물건이 없어요. 이름은 직접 적어 주세요."),
        });
    };

    return {
        drafts,
        room,
        pending,
        unsaved,
        warnings,
        addFiles,
        patch,
        remove,
        splitDraft,
        goods,
        ask,
        asking,
        askableCount: askable.length,
        /** 물어볼 사진이 모두 이미 오려져 있다 — 오리는 도구를 받을 일이 없다 */
        askableAllCut: askable.length > 0 && askable.every((draft) => draft.mask),
        cutter,
        /** 아직 오려 보지 않은 사진이 있다 */
        hasUncut: uncutNext !== undefined,
        startCutting: () => setCutter("on"),
    };
}
