import { z } from "zod";

import { socialLoginDataSchema, type LoginData, type SocialLoginData } from "@/lib/api/schemas";

/*
 * 로그인 상태 — 이 기기의 localStorage 에 둔다.
 *
 * 보관하는 것은 토큰(접근 토큰 하루, 갱신 토큰 14일)과 화면에 필요한 최소 정보(번호·아이디·닉네임·프로필 그림 주소)뿐이다.
 * 이메일·주소 같은 개인정보는 남기지 않는다.
 * 보관 위치(쿠키 방식 포함)의 최종 결정은 #97 에서 한다 — 그때 이 파일만 바꾸면 되게 화면은 여기만 거친다.
 */

const KEY = "nemo:session";
/** 로그인이 만료돼 앱이 로그아웃시켰다는 표시. 마이 화면이 이유를 알리는 데 쓰고, 다시 로그인하면 지운다 */
const ENDED_KEY = "nemo:session-ended";

const sessionSchema = z.object({
    token: z.string().min(1),
    /** 접근 토큰이 만료되면 새 접근 토큰을 받는 데 쓴다. 서버가 주기 전에 로그인한 기기에는 없다 */
    refreshToken: z.string().min(1).optional(),
    user: z.object({
        /** 소셜 로그인 시 DB 회원번호가 없으면 null. 회원번호가 필요한 API 호출 전 확인한다. */
        userIdx: z.number().int().nullable(),
        loginId: z
            .string()
            .nullish()
            .transform((value) => value ?? ""),
        nickname: z.string().optional(),
        profileImageUrl: z.string().optional(),
    }),
    savedAt: z.number(),
});

export type Session = z.infer<typeof sessionSchema>;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function storage(): Storage | null {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        // 사생활 보호 모드 등 — 로그인 상태를 남기지 못할 뿐 앱은 계속 쓴다
        return null;
    }
}

/** JWT 의 만료 시각(ms). JWT 가 아니거나 exp 가 없으면 null — 그때는 만료를 모르는 것으로 둔다 */
export function tokenExpiresAt(token: string): number | null {
    try {
        const payload = token.split(".")[1];
        if (!payload) return null;
        const padded = payload
            .replace(/-/g, "+")
            .replace(/_/g, "/")
            .padEnd(Math.ceil(payload.length / 4) * 4, "=");
        const { exp } = JSON.parse(atob(padded)) as { exp?: unknown };
        return typeof exp === "number" ? exp * 1000 : null;
    } catch {
        return null;
    }
}

function parse(raw: string | null, now: number): Session | null {
    if (!raw) return null;
    try {
        const parsed = sessionSchema.safeParse(JSON.parse(raw));
        if (!parsed.success) return null;
        const expiresAt = tokenExpiresAt(parsed.data.token);
        if (expiresAt !== null && expiresAt <= now) return null;
        return parsed.data;
    } catch {
        return null;
    }
}

// useSyncExternalStore 는 값이 그대로면 같은 객체를 돌려받아야 한다
let cache: { raw: string | null; session: Session | null } = { raw: null, session: null };

/** 지금 로그인 상태. 없거나, 망가졌거나, 토큰이 만료됐으면 null */
export function readSession(now: number = Date.now()): Session | null {
    let raw: string | null = null;
    try {
        raw = storage()?.getItem(KEY) ?? null;
    } catch {
        return null;
    }
    if (raw !== cache.raw) cache = { raw, session: parse(raw, now) };

    // 읽어 둔 뒤에 만료됐을 수 있다
    const expiresAt = cache.session ? tokenExpiresAt(cache.session.token) : null;
    if (expiresAt !== null && expiresAt <= now) cache = { raw, session: null };

    return cache.session;
}

/** 소셜 로그인 성공 응답의 json.data를 전달한다. 누락된 회원정보를 보완한 뒤 공통 저장 함수를 사용한다. */
export function saveSocialSession(data: unknown, now: number = Date.now()): boolean {
    const result = socialLoginDataSchema.safeParse(data);
    if (!result.success) {
        console.error(
            "소셜 로그인 응답 형식 오류:",
            result.error.issues.map((issue) => ({
                field: issue.path.join("."),
                message: issue.message,
            })),
        );
        return false;
    }
    return saveSession(result.data, now);
}

/** 저장하지 못하면 false — 로그인은 됐지만 다음에 다시 로그인해야 한다 */
export function saveSession(data: LoginData | SocialLoginData, now: number = Date.now()): boolean {
    try {
        const parsed = sessionSchema.safeParse({
            token: data.token,
            refreshToken: data.refreshToken ?? undefined,
            user: {
                userIdx: data.user?.userIdx ?? null,
                loginId: data.user?.loginId,
                nickname: data.user?.nickname ?? undefined,
                profileImageUrl: data.user?.profileImageUrl ?? undefined,
            },
            savedAt: now,
        });

        // 세션 데이터 유효성 검사
        if (!parsed.success) {
            console.error(
                "세션 데이터 형식 오류:",
                parsed.error.issues.map((issue) => ({
                    field: issue.path.join("."),
                    message: issue.message,
                })),
            );

            return false;
        }

        const target = storage();

        if (!target) return false;

        // 세션 저장
        target.setItem(KEY, JSON.stringify(parsed.data));

        // 기존 로그인 만료 표시 제거
        target.removeItem(ENDED_KEY);

        // 로그인 상태 변경 알림
        notify();

        return true;
    } catch (error) {
        console.error("세션 저장 실패:", error);
        return false;
    }
}

/** 로그아웃 — 이 기기의 로그인 상태만 지운다. 기록한 물건은 건드리지 않는다 */
export function clearSession(): void {
    try {
        const target = storage();
        target?.removeItem(KEY);
        target?.removeItem(ENDED_KEY);
    } catch {
        // 지울 것이 없다
    }
    notify();
}

/**
 * 로그인이 만료돼서 앱이 로그아웃시킨다 — 갱신하지 못했거나 서버가 로그인을 받아 주지 않을 때.
 * 사용자가 직접 한 로그아웃(`clearSession`)과 달리, 마이 화면에 이유를 남긴다.
 */
export function endSession(): void {
    try {
        const target = storage();
        target?.removeItem(KEY);
        target?.setItem(ENDED_KEY, "1");
    } catch {
        // 저장소에 접근할 수 없는 경우에도 상태 변경을 알린다
    }
    notify();
}

/** 로그인이 만료돼 로그아웃됐다는 표시가 남아 있는가 */
export function readSessionEnded(): boolean {
    try {
        return storage()?.getItem(ENDED_KEY) === "1";
    } catch {
        return false;
    }
}

/**
 * 저장된 로그인 — 접근 토큰이 만료됐어도 돌려준다. 없거나 망가졌으면 null.
 * `readSession`은 쓸 수 있는 로그인만 주므로, 갱신을 해 볼지 정할 때만 이것을 쓴다.
 */
export function readStoredSession(): Session | null {
    try {
        const raw = storage()?.getItem(KEY);
        if (!raw) return null;
        const parsed = sessionSchema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : null;
    } catch {
        return null;
    }
}

/** 갱신 토큰이 있고 아직 만료되지 않았으면 그 토큰. 만료를 알 수 없으면 살아 있는 것으로 본다 */
export function usableRefreshToken(session: Session, now: number = Date.now()): string | null {
    const token = session.refreshToken;
    if (!token) return null;
    const expiresAt = tokenExpiresAt(token);
    return expiresAt !== null && expiresAt <= now ? null : token;
}

/** 갱신해서 받은 새 접근 토큰으로 바꾼다. 갱신 토큰과 계정은 그대로. 저장된 로그인이 없으면 false */
export function renewAccessToken(token: string): boolean {
    const stored = readStoredSession();
    if (!stored) return false;
    try {
        const target = storage();
        if (!target) return false;
        target.setItem(KEY, JSON.stringify({ ...stored, token }));
        notify();
        return true;
    } catch {
        return false;
    }
}

export function subscribeSession(listener: () => void): () => void {
    listeners.add(listener);
    // 다른 탭에서 로그인·로그아웃한 것도 따라간다
    const onStorage = (event: StorageEvent) => {
        if (event.key === KEY || event.key === ENDED_KEY || event.key === null) listener();
    };
    globalThis.addEventListener?.("storage", onStorage as EventListener);
    return () => {
        listeners.delete(listener);
        globalThis.removeEventListener?.("storage", onStorage as EventListener);
    };
}
