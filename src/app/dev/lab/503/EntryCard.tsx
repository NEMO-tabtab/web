import { Badge } from "@/components/common";
import { cn } from "@/lib/cn";
import { FIELD_DEFS, fieldText, type EntryFields, type FieldKey } from "@/lib/community/entry";

/** 바뀐 칸을 짚는 표시 — 먹선 한 줄과 옅은 면. 색이 아니라 선과 채움으로 가린다 */
const CHANGED = "border-l-2 border-ink bg-sand";

export interface EntryCardProps {
    fields: EntryFields;
    /** 상대와 다른 칸 — 강조한다 */
    changed?: ReadonlySet<FieldKey>;
    /** 이 칸만 보인다(이름은 늘 보인다). 없으면 비어 있지 않은 모든 칸을 보인다 */
    only?: ReadonlySet<FieldKey> | null;
    className?: string;
}

/**
 * 항목 하나의 정보 카드. 둘러보기와 견주는 창이 함께 쓴다.
 * 견주는 창에서는 현재인지 제안인지 드러내지 않으려고 버전·제안자 같은 것을 담지 않는다 — 칸만 그린다.
 */
export function EntryCard({ fields, changed, only = null, className }: EntryCardProps) {
    const rows = FIELD_DEFS.filter((def) => def.key !== "name" && def.key !== "type").filter((def) => {
        if (only) return only.has(def.key);
        return fieldText(def.key, fields) !== "" || changed?.has(def.key);
    });
    const isChanged = (key: FieldKey) => changed?.has(key) ?? false;

    return (
        <div className={cn("space-y-2", className)}>
            <div>
                <p
                    className={cn(
                        "break-keep px-1.5 py-1 text-[15px] font-bold leading-snug",
                        isChanged("name") && CHANGED,
                    )}
                >
                    {fields.name || "—"}
                </p>
                <div className={cn("mt-1 inline-block px-1.5", isChanged("type") && CHANGED)}>
                    <Badge size="sm" variant="neutral">
                        {fields.type}
                    </Badge>
                </div>
            </div>
            <dl className="space-y-1.5">
                {rows.map((def) => {
                    const value = fieldText(def.key, fields);
                    return (
                        <div key={def.key} className={cn("rounded-sm px-1.5 py-1", isChanged(def.key) && CHANGED)}>
                            <dt className="text-[11px] font-bold text-ink-soft">{def.label}</dt>
                            <dd className="break-keep text-[13px] leading-snug">
                                {value || <span className="text-ink-soft">—</span>}
                            </dd>
                        </div>
                    );
                })}
            </dl>
        </div>
    );
}
