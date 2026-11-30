"use client";

import { Button, Textarea } from "@/components/common";

export interface ProductDraft {
    /** 칸을 지워도 파일 입력이 섞이지 않게 하는 화면용 번호 */
    key: number;
    text: string;
    files: File[];
}

interface ProductListFieldsProps {
    drafts: readonly ProductDraft[];
    onChange: (drafts: ProductDraft[]) => void;
    onAdd: () => void;
}

/** 상품 등록(`products[i].dto` + `products[i].files`) 입력 — 상품마다 JSON 한 칸과 사진 */
export function ProductListFields({ drafts, onChange, onAdd }: ProductListFieldsProps) {
    const patch = (key: number, next: Partial<ProductDraft>) =>
        onChange(drafts.map((draft) => (draft.key === key ? { ...draft, ...next } : draft)));

    return (
        <div className="space-y-4">
            {drafts.map((draft, i) => (
                <div key={draft.key} className="space-y-2">
                    <Textarea
                        label={`products[${i}].dto`}
                        value={draft.text}
                        onChange={(e) => patch(draft.key, { text: e.target.value })}
                        rows={Math.min(12, Math.max(4, draft.text.split("\n").length + 1))}
                        className="font-mono text-[13px]"
                        autoCapitalize="off"
                        autoCorrect="off"
                        spellCheck={false}
                    />
                    <label className="block space-y-1.5">
                        <span className="block text-[13px] font-bold text-ink">
                            products[{i}].files (여러 장) · 선택
                        </span>
                        <input
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={(e) => patch(draft.key, { files: Array.from(e.target.files ?? []) })}
                            className="file:sticker block w-full text-sm text-ink-soft file:mr-3 file:rounded-full file:bg-paper file:px-4 file:py-1.5 file:text-ink"
                        />
                    </label>
                    {drafts.length > 1 && (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onChange(drafts.filter((d) => d.key !== draft.key))}
                        >
                            상품 {i + 1} 빼기
                        </Button>
                    )}
                </div>
            ))}
            <Button variant="outline" size="sm" onClick={onAdd}>
                상품 더하기
            </Button>
        </div>
    );
}
