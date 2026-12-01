"use client";

import Image from "next/image";

import { Button, Icon, Input, Text } from "@/components/common";
import { useObjectUrl } from "@/lib/db/hooks";

import type { Draft } from "./useQuickDrafts";

function Thumbnail({ blob, alt }: { blob: Blob; alt: string }) {
    const url = useObjectUrl(blob);
    if (!url) return null;
    return <Image src={url} alt={alt} fill sizes="72px" className="object-cover" />;
}

export interface DraftRowProps {
    draft: Draft;
    /** 0부터. 화면의 "물건 n" */
    index: number;
    /** 시리즈를 골랐으면 이름 칸은 그 시리즈의 종류다 */
    hasSeries: boolean;
    onRename: (name: string) => void;
    onRemove: () => void;
}

/** 대기 중인 사진 한 줄 — 사진, 이름 칸, 빼기 */
export function DraftRow({ draft, index, hasSeries, onRename, onRemove }: DraftRowProps) {
    return (
        <li className="flex items-center gap-3">
            <div className="sticker checker relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-nemo">
                <Thumbnail blob={draft.photo} alt={`물건 ${index + 1} 사진`} />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
                <Input
                    aria-label={hasSeries ? `물건 ${index + 1} 종류` : `물건 ${index + 1} 이름`}
                    placeholder={hasSeries ? "종류 (몰라도 돼요)" : "이름 (나중에 적어도 돼요)"}
                    value={draft.name}
                    onChange={(event) => onRename(event.target.value)}
                />
                {draft.aiNote && (
                    <Text size="xs" tone="muted">
                        {draft.aiNote}
                    </Text>
                )}
            </div>
            <Button
                variant="ghost"
                shape="circle"
                size="sm"
                aria-label={`물건 ${index + 1} 빼기`}
                leftIcon={<Icon name="close" className="text-lg" />}
                onClick={onRemove}
            />
        </li>
    );
}
