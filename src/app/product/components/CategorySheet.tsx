"use client";

import { Chip } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { categorySections } from "@/lib/categories";

export interface CategorySheetProps {
    open: boolean;
    onClose: () => void;
    /** 지금 고른 카테고리 */
    current: string;
    /** 전에 쓴 카테고리 */
    used: readonly string[];
    onPick: (category: string) => void;
}

/**
 * 카테고리 '전체 보기' 창(#501). 등록 화면의 칩은 흔한 종류만 두고, 나머지 굿즈 종류와 전에 쓴 카테고리는
 * 여기서 묶음별로 고른다 — 종류가 늘어도 등록 화면이 길어지지 않는다. 누르면 고르고 바로 닫는다.
 */
export function CategorySheet({ open, onClose, current, used, onPick }: CategorySheetProps) {
    const sections = categorySections(used, current);
    const picked = current.trim();

    return (
        <Modal open={open} onClose={onClose} title="카테고리 고르기">
            <div className="space-y-4">
                {sections.map((section) => (
                    <section key={section.title} aria-label={section.title}>
                        <p className="mb-2 block text-xs font-bold text-ink-soft">{section.title}</p>
                        <div className="flex flex-wrap gap-2">
                            {section.categories.map((category) => (
                                <Chip
                                    key={category}
                                    selected={picked === category}
                                    onClick={() => {
                                        onPick(category);
                                        onClose();
                                    }}
                                >
                                    {category}
                                </Chip>
                            ))}
                        </div>
                    </section>
                ))}
            </div>
        </Modal>
    );
}
