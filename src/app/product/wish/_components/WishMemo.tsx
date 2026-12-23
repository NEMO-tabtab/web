"use client";

import { useEffect, useRef, useState } from "react";

import { Icon, Input } from "@/components/common";
import { cn } from "@/lib/cn";
import type { Wish } from "@/lib/db";
import { updateWish } from "@/lib/db/wishes";
import { memoEdit, oneLineMemo } from "@/lib/wish/view";

/** "저장했어요"를 보여 두는 시간 */
const SAVED_MS = 1800;

type SaveState = "idle" | "saving" | "saved" | "failed";

/**
 * 찜 카드의 한 줄 메모(#564). 고치기 화면에 들어가지 않고 목록에서 바로 적는다.
 * 누르면 그 자리가 입력 칸이 되고, 칸에서 나오거나 완료를 누르면 저절로 저장한다. Esc 는 적던 것을 버린다.
 * 저장은 기존 `updateWish` 에 메모만 바꾼 값을 넘긴다 — 저장 형식과 저장소 코드는 그대로다.
 */
export function WishMemo({ wish }: { wish: Wish }) {
    const shown = oneLineMemo(wish.memo);
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(shown);
    const [state, setState] = useState<SaveState>("idle");
    const inputRef = useRef<HTMLInputElement>(null);
    /** Esc 로 나왔는가 — 이어서 오는 blur 에서 저장하지 않는다 */
    const cancelled = useRef(false);

    useEffect(() => {
        if (editing) inputRef.current?.focus();
    }, [editing]);

    useEffect(() => {
        if (state !== "saved") return;
        const timer = window.setTimeout(() => setState("idle"), SAVED_MS);
        return () => window.clearTimeout(timer);
    }, [state]);

    // 저장 직후 목록이 새 값을 읽어 오기 전에 옛 메모가 잠깐 보이지 않게, 저장한 글을 먼저 보인다
    const display = state === "saved" ? oneLineMemo(draft) : shown;

    const open = () => {
        setDraft(shown);
        setState("idle");
        setEditing(true);
    };

    const commit = async () => {
        if (cancelled.current) {
            cancelled.current = false;
            setEditing(false);
            return;
        }
        const input = memoEdit(wish, draft);
        if (!input) {
            setEditing(false);
            return;
        }
        setState("saving");
        try {
            await updateWish(wish.id, input);
            setEditing(false);
            setState("saved");
        } catch {
            setState("failed");
        }
    };

    return (
        <div>
            {editing ? (
                <Input
                    ref={inputRef}
                    aria-label={`${wish.name} 메모`}
                    placeholder="예: 다음 주 재입고"
                    value={draft}
                    enterKeyHint="done"
                    onChange={(event) => setDraft(event.target.value)}
                    onBlur={() => void commit()}
                    onKeyDown={(event) => {
                        if (event.key === "Enter") {
                            event.preventDefault();
                            event.currentTarget.blur();
                        } else if (event.key === "Escape") {
                            cancelled.current = true;
                            event.currentTarget.blur();
                        }
                    }}
                    error={state === "failed" ? "저장하지 못했어요. 칸을 다시 눌러 적어 주세요." : undefined}
                    className="!py-2"
                />
            ) : (
                <button
                    type="button"
                    onClick={open}
                    aria-label={display ? `메모 고치기: ${display}` : `${wish.name}에 메모 적기`}
                    className={cn(
                        "sticker-press flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm",
                        display ? "bg-cream text-ink" : "border-2 border-dashed border-line text-ink-soft",
                    )}
                >
                    {/* 저장한 뒤 잠깐 연필이 체크로 바뀐다 — 글을 밀어내지 않으려고 글자 대신 아이콘으로 알린다 */}
                    <Icon
                        name={state === "saved" ? "check" : display ? "pencil" : "plus"}
                        className={state === "saved" ? "text-ink" : "text-ink-soft"}
                    />
                    <span className="min-w-0 flex-1 truncate">{display || "한 줄 메모"}</span>
                </button>
            )}
            {/* 화면 읽기 프로그램에 저장을 알린다. 보이는 표시는 단추 안의 체크다 */}
            <p aria-live="polite" className="sr-only">
                {state === "saved" ? "메모를 저장했어요" : ""}
            </p>
        </div>
    );
}
