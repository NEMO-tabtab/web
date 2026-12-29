"use client";

import { useMemo, useState } from "react";

import { Button, Card, Chip, Input, Text, Textarea } from "@/components/common";
import { COMMON_CATEGORIES } from "@/lib/categories";
import {
    ENTRY_TYPES,
    FIELD_LABEL,
    LINE_SEPARATOR,
    ORIGINS,
    cleanFields,
    diffKeys,
    findSimilar,
    listText,
    parseList,
    type EntryFields,
} from "@/lib/community/entry";
import { REASON_MAX, type Entry } from "@/lib/community/registry";

/** 입력 중인 값 — 목록 칸은 글 그대로 둔다 */
interface Draft {
    type: EntryFields["type"];
    name: string;
    aliases: string;
    parent: string;
    origin: string;
    maker: string;
    kind: string;
    look: string;
    lookalikes: string;
    lineup: string;
    sources: string;
    note: string;
    reason: string;
}

const draftOf = (fields: EntryFields): Draft => ({
    ...fields,
    aliases: listText(fields.aliases),
    lookalikes: listText(fields.lookalikes),
    lineup: listText(fields.lineup),
    sources: fields.sources.join("\n"),
    reason: "",
});

const fieldsOf = (draft: Draft): EntryFields =>
    cleanFields({
        ...draft,
        aliases: parseList(draft.aliases),
        lookalikes: parseList(draft.lookalikes),
        lineup: parseList(draft.lineup),
        sources: parseList(draft.sources, 120, LINE_SEPARATOR),
    });

export interface EntryFormProps {
    mode: "register" | "propose";
    /** 처음 값. 고치기 제안이면 지금의 현재 정보다 */
    initial: EntryFields;
    /** 등록할 때 이름이 닮은 것을 찾을 목록 */
    existing?: readonly Entry[];
    /** 닮은 항목을 눌러 그것의 고치기 제안으로 가기 */
    onOpenSimilar?: (id: string) => void;
    /** 오류 글을 돌려주면 보여 주고, null 이면 성공이다 */
    onSubmit: (fields: EntryFields, reason: string) => string | null;
    onCancel?: () => void;
}

/**
 * 등록하는 창과 고치기 제안 창(#503)의 입력 칸. 두 가지가 같은 칸을 쓴다 — 고치기 제안은 지금의 현재 정보에서 시작하고,
 * 바뀐 칸을 짚어 주며, 왜 고치는지 한 줄을 받는다.
 */
export function EntryForm({ mode, initial, existing = [], onOpenSimilar, onSubmit, onCancel }: EntryFormProps) {
    const [draft, setDraft] = useState<Draft>(() => draftOf(initial));
    const [error, setError] = useState<string | null>(null);

    const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
        setDraft((prev) => ({ ...prev, [key]: value }));
        setError(null);
    };

    const fields = useMemo(() => fieldsOf(draft), [draft]);
    const changed = useMemo(
        () => new Set(mode === "propose" ? diffKeys(initial, fields) : []),
        [mode, initial, fields],
    );
    const similar = useMemo(() => (mode === "register" ? findSimilar(existing, fields) : []), [mode, existing, fields]);
    /** 칸 이름 옆에 붙는 표시 — 고치기 제안에서 바꾼 칸 */
    const mark = (key: keyof EntryFields) => (changed.has(key) ? `${FIELD_LABEL[key]} (바꿈)` : FIELD_LABEL[key]);

    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        setError(onSubmit(fields, draft.reason));
    };

    return (
        <form
            onSubmit={submit}
            // 칸이 비었을 때 브라우저 말풍선 대신 이 화면의 안내문을 쓴다
            noValidate
            className="space-y-4"
            aria-label={mode === "register" ? "새 정보 등록" : "고치기 제안"}
        >
            <div>
                <span className="mb-1.5 block text-[13px] font-bold text-ink">{mark("type")}</span>
                <div className="flex flex-wrap gap-2" role="group" aria-label="무엇인가요">
                    {ENTRY_TYPES.map((type) => (
                        <Chip
                            key={type}
                            selected={draft.type === type}
                            onClick={() => set("type", type)}
                            aria-pressed={draft.type === type}
                        >
                            {type}
                        </Chip>
                    ))}
                </div>
            </div>

            <div className="space-y-2">
                <Input
                    label={mark("name")}
                    required
                    placeholder="예: 미스터 두낫띵"
                    hint="한국에서 부르는 이름"
                    value={draft.name}
                    maxLength={60}
                    onChange={(event) => set("name", event.target.value)}
                />
                {similar.length > 0 && (
                    <Card variant="sunken" padding="xs" className="space-y-1.5" role="status">
                        <Text size="xs" weight="bold">
                            이미 비슷한 것이 있어요. 같은 것이면 새로 만들지 말고 고치기 제안을 해 주세요.
                        </Text>
                        <div className="flex flex-wrap gap-2">
                            {similar.map((entry) => (
                                <Button
                                    key={entry.id}
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => onOpenSimilar?.(entry.id)}
                                >
                                    {entry.fields.name} 고치기
                                </Button>
                            ))}
                        </div>
                    </Card>
                )}
            </div>

            <Input
                label={mark("aliases")}
                placeholder="예: Mr. Donothing"
                hint="원제, 영어 이름, 줄임말을 쉼표로 나눠 적어요"
                value={draft.aliases}
                onChange={(event) => set("aliases", event.target.value)}
            />
            <Input
                label={mark("parent")}
                hint="어느 작품·시리즈에 속하나요 (캐릭터라면 시리즈 이름)"
                value={draft.parent}
                maxLength={60}
                onChange={(event) => set("parent", event.target.value)}
            />

            <div>
                <span className="mb-1.5 block text-[13px] font-bold text-ink">{mark("origin")}</span>
                <div className="flex flex-wrap gap-2" role="group" aria-label="나라">
                    {ORIGINS.map((origin) => (
                        <Chip
                            key={origin}
                            selected={draft.origin === origin}
                            // 한 번 더 누르면 비운다
                            onClick={() => set("origin", draft.origin === origin ? "" : origin)}
                            aria-pressed={draft.origin === origin}
                        >
                            {origin}
                        </Chip>
                    ))}
                </div>
            </div>

            <Input
                label={mark("maker")}
                placeholder="예: Dreams Inc."
                value={draft.maker}
                maxLength={60}
                onChange={(event) => set("maker", event.target.value)}
            />

            <div className="space-y-2">
                <Input
                    label={mark("kind")}
                    placeholder="예: 피규어"
                    value={draft.kind}
                    maxLength={40}
                    onChange={(event) => set("kind", event.target.value)}
                />
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="자주 쓰는 굿즈 종류">
                    {COMMON_CATEGORIES.map((kind) => (
                        <Chip key={kind} onClick={() => set("kind", kind)}>
                            {kind}
                        </Chip>
                    ))}
                </div>
            </div>

            <Textarea
                label={mark("look")}
                rows={3}
                placeholder="예: 하얗고 매끈한 콩 모양, 점 눈 두 개, 입 없음"
                hint="색, 모양, 눈·입, 몸이나 박스에 적힌 글자. 보이는 것만 적어요"
                value={draft.look}
                maxLength={200}
                onChange={(event) => set("look", event.target.value)}
            />
            <Input
                label={mark("lookalikes")}
                hint="이름을 쉼표로 나눠 적어요"
                value={draft.lookalikes}
                onChange={(event) => set("lookalikes", event.target.value)}
            />
            <Textarea
                label={mark("lineup")}
                rows={2}
                hint="캐릭터나 종류 이름을 쉼표로 나눠 적어요"
                value={draft.lineup}
                onChange={(event) => set("lineup", event.target.value)}
            />
            <Textarea
                label={mark("sources")}
                rows={2}
                hint="공식 페이지 주소나 어디서 봤는지. 한 줄에 하나씩"
                value={draft.sources}
                onChange={(event) => set("sources", event.target.value)}
            />
            <Textarea
                label={mark("note")}
                rows={2}
                value={draft.note}
                maxLength={300}
                onChange={(event) => set("note", event.target.value)}
            />

            <Text size="xs" tone="muted" className="break-keep">
                사진은 받지 않아요. 이용 권리를 확인할 수 없어서예요. 아는 만큼만 적어도 돼요.
            </Text>

            {mode === "propose" && (
                <div className="space-y-2">
                    <Text size="xs" weight="bold" role="status">
                        {changed.size > 0
                            ? `바뀐 칸 ${changed.size}개: ${[...changed].map((key) => FIELD_LABEL[key]).join(", ")}`
                            : "아직 바뀐 칸이 없어요."}
                    </Text>
                    <Input
                        label="왜 고치나요"
                        required
                        hint="한 줄로 적어요. 견주는 사람이 이유를 볼 수 있어요"
                        value={draft.reason}
                        maxLength={REASON_MAX}
                        onChange={(event) => set("reason", event.target.value)}
                    />
                </div>
            )}

            {error && (
                <Text size="sm" tone="danger" weight="bold" role="alert">
                    {error}
                </Text>
            )}

            <div className="flex flex-wrap gap-2">
                <Button type="submit">{mode === "register" ? "초안으로 등록하기" : "고치기 제안 올리기"}</Button>
                {onCancel && (
                    <Button type="button" variant="ghost" onClick={onCancel}>
                        취소
                    </Button>
                )}
            </div>
        </form>
    );
}
