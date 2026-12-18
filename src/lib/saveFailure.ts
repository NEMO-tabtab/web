/*
 * 굿즈를 저장하거나 지우다 실패했을 때 화면에 보일 말(#99).
 *
 * 전에는 브라우저의 기본 경고창(`alert`)으로 "실패했습니다"만 알렸다. 기본 경고창은 앱의 모양과 다르고,
 * 무엇을 하면 되는지를 말하지 않는다. 여기서는 무엇이 안 됐는지와 다음에 할 일을 함께 적는다(디자인 규칙 U7).
 */

export type SaveAction = "add" | "edit" | "delete";

/**
 * 기기의 저장 공간이 모자라 실패했는가.
 * 브라우저는 `QuotaExceededError`를 던지고, Dexie는 같은 이름으로 옮기거나 거래가 끊긴 오류(`AbortError`)의 `inner`에 담는다.
 */
export function isStorageFull(error: unknown): boolean {
    for (let current = error, depth = 0; current && depth < 4; depth += 1) {
        if (typeof current !== "object") return false;
        const { name, inner } = current as { name?: unknown; inner?: unknown };
        if (name === "QuotaExceededError") return true;
        current = inner;
    }
    return false;
}

/** 실패를 알리는 한 줄 — 무엇이 안 됐는지, 그리고 다음에 할 일 */
export function saveFailureMessage(action: SaveAction, error: unknown): string {
    // 지우기는 목록으로 떠난 뒤에 알림으로 뜬다 — 한 줄에 들어가게 짧게 쓴다
    if (action === "delete") return "지우지 못했어요. 다시 열어 지워 주세요.";
    if (isStorageFull(error)) {
        return "기기의 저장 공간이 모자라 저장하지 못했어요. 공간을 비운 뒤 다시 눌러 주세요.";
    }
    return action === "add"
        ? "등록하지 못했어요. 잠시 후 다시 눌러 주세요."
        : "고친 내용을 저장하지 못했어요. 잠시 후 다시 눌러 주세요.";
}
