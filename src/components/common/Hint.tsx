"use client";

import React from "react";

import { type HintKind, isHintVisible } from "@/lib/hints";
import { useHintMode } from "@/lib/useHintMode";

export interface HintProps {
    /** 이 설명이 하던 일. 모드에 따라 보일지 말지가 이 값으로 정해진다 */
    kind: HintKind;
    as?: "p" | "span" | "div";
    id?: string;
    className?: string;
    children: React.ReactNode;
}

/**
 * 화면의 설명 문구(#352). 설명 보이기 모드가 이 설명의 종류를 숨기면 아무것도 그리지 않는다.
 *
 * 개인정보·AI 전송·공유·삭제 같은 고지와 오류 문구에는 쓰지 않는다 — 그런 글은 어떤 모드에서도 보여야 한다.
 * 이 부품만 클라이언트 경계이고, 이것을 쓰는 부품(Section·PageHeader 등)은 그대로 서버 컴포넌트일 수 있다.
 */
export function Hint({ kind, as: Tag = "p", id, className, children }: HintProps) {
    const mode = useHintMode();
    if (!isHintVisible(kind, mode)) return null;
    return (
        <Tag id={id} className={className}>
            {children}
        </Tag>
    );
}
