import { ApiError, apiFetch, jsonPart } from "./client";
import { loginDataSchema, loginIdCheckSchema, refreshDataSchema, type LoginData } from "./schemas";
import { WAKE_TIMEOUT_MS } from "./wake";

/*
 * 인증 호출. 화면은 fetch 를 직접 부르지 않고 여기를 거친다.
 *
 * 명세에 없어 가정한 것 (실제 응답을 보면 고친다):
 * - 로그인 실패는 401 또는 400, 혹은 200 에 success:false 로 온다
 * - 가입할 때 아이디 중복은 400·409, 혹은 200 에 success:false 로 온다
 *
 * 실제 응답으로 확인한 것 (2026-11-19):
 * - 아이디 중복 확인은 중복이어도 200 이고, 쓸 수 있는지는 data.isAvailable 에 담긴다
 */

/** 갱신은 잠든 서버가 깨어나는 시간까지 기다린다(#307) */
const REFRESH_TIMEOUT_MS = WAKE_TIMEOUT_MS;

export function login(loginId: string, password: string): Promise<LoginData> {
    return apiFetch({ method: "POST", path: "/api/user/login", json: { loginId, password } }, loginDataSchema);
}

/**
 * 갱신 토큰으로 새 접근 토큰을 받는다. 갱신 토큰이 만료됐거나 올바르지 않거나 탈퇴한 계정이면 서버가 401 로 답한다.
 * 서버가 꺼져 있거나 느리면 네트워크·시간 초과 오류로 던진다 — 그때는 로그인을 풀지 않고 나중에 다시 해 본다.
 */
export async function refreshAccessToken(refreshToken: string): Promise<string> {
    const data = await apiFetch(
        { method: "POST", path: "/api/user/refresh", json: { refreshToken }, timeoutMs: REFRESH_TIMEOUT_MS },
        refreshDataSchema,
    );
    return data.token;
}

/** 명세의 UserWrite 중 가입 화면이 받는 것. 이름은 받지 않는다(#396) */
export interface SignupInput {
    loginId: string;
    password: string;
    nickname: string;
    email: string;
    gender: string;
    zipcode: string;
    address: string;
    addressSub: string;
}

export async function signup(input: SignupInput): Promise<void> {
    // 서버가 아직 가입할 때 이름을 필수로 받는다. 이름을 묻지 않으니 닉네임을 이름 자리에 보낸다.
    // 서버가 이름을 선택으로 풀면 이 줄을 지운다(#396)
    const dto = { ...input, name: input.nickname };
    const form = new FormData();
    form.append("dto", jsonPart(dto));
    await apiFetch({ method: "POST", path: "/api/user/insert", form });
}

/** 서버가 요청을 받아들이지 않았다 — 입력(아이디·비밀번호·중복)의 문제 */
export function isRejected(error: unknown): boolean {
    if (!(error instanceof ApiError)) return false;
    if (error.kind === "envelope") return true;
    return error.kind === "http" && (error.status === 400 || error.status === 401 || error.status === 409);
}

/** 쓸 수 있는 아이디인지. 서버가 답하지 못하면(꺼짐·지연) 던진다 — 부르는 쪽은 "모름"으로 다룬다 */
export async function checkLoginId(loginId: string): Promise<"available" | "taken"> {
    const data = await apiFetch({ method: "GET", path: "/api/user/checkId", query: { loginId } }, loginIdCheckSchema);
    return data.isAvailable ? "available" : "taken";
}
