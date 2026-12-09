import type { ApiEnvelope } from "./client";

/*
 * 모의 서버 — 명세에 적힌 예상 응답을 돌려준다. `NEXT_PUBLIC_API_MOCK=true` 일 때만 쓰이고,
 * 같은 응답을 테스트가 함께 쓴다. 실제 응답을 보게 되면 여기와 schemas.ts 를 같이 고친다.
 *
 * 입력값으로 상황을 고른다:
 *   아이디 `taken`    — 이미 쓰는 아이디 (중복 확인은 200 에 isAvailable:false, 가입은 400)
 *   아이디 `down`     — 서버가 DB 에 연결하지 못함 (2026-11 에 실제로 본 500 응답)
 *   아이디 `offline`  — 응답 자체를 못 받음
 *   아이디 `odd`      — 성공인데 data 가 예상과 다른 형식
 *   아이디 `late`     — 가입을 서버가 늦게 처리: 첫 가입은 처리되지만 답을 받지 못하고, 다시 보내면 이미 쓰는 아이디(400)
 *   비밀번호 `wrong`  — 로그인 401
 *   바코드 `0000…`    — 못 찾음 (명세대로 500)
 *   바코드 `9999…`    — 응답 자체를 못 받음
 *   바코드 `7777…`    — 성공인데 쓸 만한 값이 없음
 *   바코드 등록 `8888…` — 이미 누가 올린 바코드 (409)
 *   바코드 등록 `9999…` — 응답 자체를 못 받음
 *   번호 `999999`     — 없는 상품·카테고리·알람
 *   상품 이름 `거절`  — 상품 등록이 400 (묶음 전체가 취소된다)
 *   상품 이름 `장애`  — 상품 등록이 500
 *   상품 이름 `끊김`  — 상품 등록의 응답을 받지 못함
 *   탈퇴 회원 번호 `999999` — 없는 회원(500), `777777` — 서버가 DB 에 연결하지 못함, `888888` — 응답을 받지 못함
 *
 * 잠든 서버 흉내(#307): `sleepMs` 를 주면 처음 받은 요청이 그만큼 붙잡혀 있고, 그 사이 온 요청도 함께 기다린다.
 * 깨어난 뒤에는 바로 답한다. 화면에서는 `NEXT_PUBLIC_API_MOCK_SLEEP_MS` 로 정한다.
 */

const json = (status: number, body: ApiEnvelope) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const base64Url = (value: string) => btoa(value).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** 서명이 가짜인 JWT 모양 토큰. 만료(exp)만 진짜처럼 넣는다 */
export function fakeToken(userIdx: number, expiresAt: number): string {
    const header = base64Url(JSON.stringify({ alg: "none", typ: "JWT" }));
    const payload = base64Url(JSON.stringify({ sub: String(userIdx), exp: Math.floor(expiresAt / 1000) }));
    return `${header}.${payload}.mock`;
}

/** 실제 서버가 돌려준 data 를 옮긴 것 (2026-11-19) */
export const sample = {
    product: {
        productIdx: 1,
        userIdx: 1,
        productNm: "맥북프로",
        productPrice: null,
        productValue: null,
        productCnt: null,
        status: null,
        serialNo: null,
        modelNm: null,
        brandNm: null,
        barcodeIdx: null,
        prchPlace: null,
        content: "회사 업무용",
        information: null,
        selCategory: null,
        selTag: null,
        carrotYn: null,
        prchDate: null,
        regDate: "2026-07-24 04:26:29",
        updDate: "2026-08-29 09:00:59",
        delDate: null,
        files: [],
        categoryIdx: 1,
        barcode: "880100000001",
        place: "책상",
        placeSub: "왼쪽서랍",
    },
    categories: [
        { categoryIdx: 1, userIdx: 1, categoryNm: "전자기기", emoji: "💻", color: "#3B82F6" },
        { categoryIdx: 5, userIdx: 3, categoryNm: "의류", emoji: "👕", color: "#F97316" },
        { categoryIdx: 4, userIdx: 2, categoryNm: "취미", emoji: "🎮", color: "#A855F7" },
    ],
    alarms: [
        {
            alarmIdx: 1,
            productIdx: 1,
            title: "위치변경",
            content: "맥북 위치가 변경되었습니다.",
            regDate: "2026-07-24 04:26:29",
        },
        {
            alarmIdx: 2,
            productIdx: 2,
            title: "재고확인",
            content: "아이폰 등록이 완료되었습니다.",
            regDate: "2026-07-24 04:26:29",
        },
    ],
};

export const expected = {
    loginOk: (loginId: string, now: number = Date.now()): ApiEnvelope => ({
        success: true,
        message: "로그인이 완료되었습니다.",
        code: 200,
        data: {
            token: fakeToken(1, now + 24 * 60 * 60 * 1000),
            refreshToken: fakeToken(1, now + 14 * 24 * 60 * 60 * 1000),
            // 명세의 UserRead 예시 값
            user: {
                userIdx: 1,
                loginId,
                name: "홍길동",
                nickname: "길동이",
                email: "user@example.com",
                gender: "M",
                credits: 0,
                zipcode: "06234",
                address: "서울시 강남구",
                addressSub: "101호",
                loginType: "0001",
                loginTypeNm: "일반회원",
                exitYn: "N",
                profileImageUrl: null,
                regDate: "2026-08-01T10:30:00",
            },
        },
    }),
    /** 갱신 토큰으로 새 접근 토큰을 받는다 (NEMO-tabtab/api#10) — 서버 코드의 응답을 옮긴 것 */
    refreshOk: (now: number = Date.now()): ApiEnvelope => ({
        success: true,
        message: "토큰 갱신 성공",
        code: 200,
        data: { token: fakeToken(1, now + 24 * 60 * 60 * 1000) },
    }),
    refreshRejected: {
        success: false,
        message: "로그인이 만료되었거나 올바르지 않습니다. 다시 로그인해 주세요.",
        code: 401,
        error: "로그인이 만료되었거나 올바르지 않습니다. 다시 로그인해 주세요.",
    },
    loginWrong: {
        success: false,
        message: "아이디 또는 비밀번호가 올바르지 않습니다.",
        code: 401,
        error: "Bad credentials",
    },
    idTaken: {
        success: false,
        message: "이미 사용 중인 아이디입니다.",
        code: 400,
        error: "loginId duplicated",
    },
    /** 가입할 때 서버가 이름을 필수로 받는다(2026-12-09 확인). 모의 서버도 같게 거절한다 */
    nameRequired: {
        success: false,
        message: "이름은 필수입니다.",
        code: 400,
        error: "name required",
    },
    ok: (message: string): ApiEnvelope => ({ success: true, message, code: 200 }),
    /** 실제 응답 형식 (2026-11-19). 중복일 때의 message 는 보지 못해 짐작한 것 */
    idCheck: (loginId: string, isAvailable: boolean): ApiEnvelope => ({
        success: true,
        message: isAvailable ? "사용 가능한 아이디입니다." : "이미 사용 중인 아이디입니다.",
        code: 200,
        data: { isAvailable, loginId, canRejoin: false },
    }),
    /** 2026-11-18·19 에 실제 서버가 돌려준 응답 */
    dbDown: {
        success: false,
        message: "서버 내부 오류가 발생했습니다.",
        code: 500,
        error: "org.springframework.jdbc.CannotGetJdbcConnectionException: Failed to obtain JDBC Connection",
    },
    /** 실제 응답의 필드는 barcode·productNm·type·color·brandNm 이다 (2026-11-19). modelNm 은 오지 않았다 */
    barcodeOk: (barcode: string): ApiEnvelope => ({
        success: true,
        message: "조회되었습니다.",
        code: 200,
        data: {
            barcodeIdx: 1,
            barcode,
            productNm: "네모 미니 피규어 시리즈 1",
            brandNm: "네모토이",
            modelNm: "NM-001",
        },
    }),
    barcodeEmpty: { success: true, message: "조회되었습니다.", code: 200, data: { barcodeIdx: 2, productNm: "" } },
    /** 실제 응답 (2026-11-19) */
    barcodeNotFound: {
        success: false,
        message: "요청 처리 중 오류가 발생했습니다.",
        code: 500,
        error: "등록된 바코드 정보를 찾을 수 없습니다.",
    },
    /** 바코드 등록 (NEMO-tabtab/api#4) — 서버 코드의 응답을 옮긴 것 */
    barcodeSaved: (data: unknown): ApiEnvelope => ({ success: true, message: "등록되었습니다.", code: 200, data }),
    barcodeExists: {
        success: false,
        message: "이미 등록된 바코드입니다.",
        code: 409,
        error: "이미 등록된 바코드입니다.",
    },
    /* 아래는 실제 응답을 옮긴 것 (2026-11-19) */
    health: { success: true, message: "ok", code: 200 },
    found: (data: unknown): ApiEnvelope => ({ success: true, message: "조회되었습니다.", code: 200, data }),
    /** 없는 상품 — 200 인데 data 가 없다 */
    productMissing: { success: true, message: "조회되었습니다.", code: 200 },
    /** 없는 카테고리·알람 — 500 */
    notFound: (what: string): ApiEnvelope => ({
        success: false,
        message: "요청 처리 중 오류가 발생했습니다.",
        code: 500,
        error: `${what} 정보를 찾을 수 없습니다.`,
    }),
    oddShape: { success: true, message: "로그인이 완료되었습니다.", code: 200, data: { accessToken: "x" } },
    notMocked: { success: false, message: "모의 서버에 없는 호출입니다.", code: 501 },
} satisfies Record<string, ApiEnvelope | ((...args: never[]) => ApiEnvelope)>;

async function readDto(body: BodyInit | null | undefined): Promise<Record<string, unknown>> {
    try {
        if (typeof body === "string") return JSON.parse(body);
        if (body instanceof FormData) {
            const dto = body.get("dto");
            return dto instanceof Blob ? JSON.parse(await dto.text()) : {};
        }
    } catch {
        // 아래에서 빈 값으로 다룬다
    }
    return {};
}

const badRequest = (message: string) => json(400, { success: false, message, code: 400, error: message });

/** `products[i].dto` + `products[i].files`. 하나라도 문제가 있으면 아무것도 등록하지 않는다 */
function createProducts(body: BodyInit | null | undefined): Response {
    const dtos = new Map<string, FormDataEntryValue>();
    const indexes = new Set<string>();
    if (body instanceof FormData) {
        body.forEach((value, key) => {
            const [, index, part] = /^products\[(\d+)\]\.(dto|files)$/.exec(key) ?? [];
            if (index === undefined) return;
            indexes.add(index);
            if (part === "dto") dtos.set(index, value);
        });
    }
    if (indexes.size === 0) return badRequest("등록할 상품이 없습니다.");

    const names: string[] = [];
    for (const index of indexes) {
        const dto = dtos.get(index);
        // 파일 파트(Blob)로 온 dto 는 실제 서버도 읽지 못한다
        if (typeof dto !== "string" || !dto) return badRequest(`products[${index}] 상품 정보(dto)가 없습니다.`);
        try {
            names.push(String(JSON.parse(dto).productNm ?? ""));
        } catch {
            return badRequest("잘못된 JSON 형식입니다.");
        }
    }

    if (names.includes("끊김")) throw new TypeError("Failed to fetch");
    if (names.includes("장애")) return json(500, expected.dbDown);
    if (names.includes("거절")) return badRequest("입력한 값을 확인해 주세요.");
    return json(200, { success: true, message: "상품 등록이 완료되었습니다.", code: 200, data: names.length });
}

export function createMockFetch({ delayMs, sleepMs = 0 }: { delayMs: number; sleepMs?: number }) {
    /** 잠든 서버가 깨어나는 때. 처음 요청을 받은 순간부터 센다 */
    let wakesAt: number | null = null;
    /** 늦게 처리한 가입(`late`)이 이미 만든 아이디 */
    const registered = new Set<string>();

    /** 잠든 동안 온 요청은 깨어날 때까지 붙잡아 둔다. 호출한 쪽이 포기하면(abort) 거기서 끝난다 */
    const holdWhileAsleep = async (signal?: AbortSignal | null) => {
        if (sleepMs <= 0) return;
        wakesAt ??= Date.now() + sleepMs;
        const remaining = wakesAt - Date.now();
        if (remaining <= 0) return;
        await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(resolve, remaining);
            signal?.addEventListener(
                "abort",
                () => {
                    clearTimeout(timer);
                    reject(new DOMException("Aborted", "AbortError"));
                },
                { once: true },
            );
        });
    };

    return async function mockFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
        await holdWhileAsleep(init.signal);
        if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));

        const url = new URL(String(input));
        const route = `${init.method ?? "GET"} ${url.pathname}`;
        const dto = await readDto(init.body);
        const loginId = String(dto.loginId ?? url.searchParams.get("loginId") ?? "");

        if (loginId === "offline") throw new TypeError("Failed to fetch");
        if (loginId === "down") return json(500, expected.dbDown);

        if (init.method === undefined || init.method === "GET") {
            const barcode = /^\/api\/barcode\/([^/]+)$/.exec(url.pathname)?.[1];
            if (barcode !== undefined) {
                if (barcode.startsWith("9999")) throw new TypeError("Failed to fetch");
                if (barcode.startsWith("0000")) return json(500, expected.barcodeNotFound);
                if (barcode.startsWith("7777")) return json(200, expected.barcodeEmpty);
                return json(200, expected.barcodeOk(decodeURIComponent(barcode)));
            }

            const one = /^\/api\/(product|category|alarm)\/(\d+)$/.exec(url.pathname);
            if (one) {
                const missing = one[2] === "999999";
                if (one[1] === "product") {
                    return json(200, missing ? expected.productMissing : expected.found(sample.product));
                }
                if (one[1] === "category") {
                    return missing
                        ? json(500, expected.notFound("카테고리"))
                        : json(200, expected.found(sample.categories[0]));
                }
                return missing ? json(500, expected.notFound("알람")) : json(200, expected.found(sample.alarms[0]));
            }

            const list = /^\/api\/(category|alarm)\/list$/.exec(url.pathname)?.[1];
            if (list !== undefined) {
                const all: unknown[] = list === "category" ? sample.categories : sample.alarms;
                // 실제 서버처럼 page·size 를 빼면 빈 목록을 준다
                const page = Number(url.searchParams.get("page") ?? 0);
                const size = Number(url.searchParams.get("size") ?? 0);
                const content = all.slice((page - 1) * size, page * size);
                return json(200, expected.found({ content, page, size, total: all.length }));
            }
        }

        switch (route) {
            case "POST /api/user/login":
                if (dto.password === "wrong") return json(401, expected.loginWrong);
                if (loginId === "odd") return json(200, expected.oddShape);
                return json(200, expected.loginOk(loginId));
            case "POST /api/user/refresh": {
                // 시험용: 갱신 토큰이 "expired" 이면 만료, "offline" 이면 연결 실패, "down" 이면 서버 오류
                const refreshToken = String(dto.refreshToken ?? "");
                if (refreshToken === "offline") throw new TypeError("Failed to fetch");
                if (refreshToken === "down") return json(500, expected.dbDown);
                if (refreshToken === "" || refreshToken === "expired") return json(401, expected.refreshRejected);
                return json(200, expected.refreshOk());
            }
            case "POST /api/barcode/insert": {
                const barcode = String(dto.barcode ?? "");
                if (barcode.startsWith("9999")) throw new TypeError("Failed to fetch");
                if (barcode.startsWith("8888")) return json(409, expected.barcodeExists);
                return json(
                    200,
                    expected.barcodeSaved({
                        barcode,
                        productNm: dto.productNm ?? null,
                        type: null,
                        color: null,
                        brandNm: dto.brandNm ?? null,
                    }),
                );
            }
            case "POST /api/product":
                return createProducts(init.body);
            case "GET /api/health":
                return json(200, expected.health);
            case "GET /api/user/checkId":
                return json(200, expected.idCheck(loginId, loginId !== "taken" && !registered.has(loginId)));
            case "POST /api/user/insert":
                if (loginId === "taken" || registered.has(loginId)) return json(400, expected.idTaken);
                if (!String(dto.name ?? "").trim()) return json(400, expected.nameRequired);
                if (loginId === "late") {
                    // 서버는 가입을 처리했지만 답이 닿지 않았다
                    registered.add(loginId);
                    throw new TypeError("Failed to fetch");
                }
                return json(200, expected.ok("회원가입이 완료되었습니다."));
            case "POST /api/user/exit":
                if (dto.userIdx === 888888) throw new TypeError("Failed to fetch");
                if (dto.userIdx === 777777) return json(500, expected.dbDown);
                if (dto.userIdx === 999999) return json(500, expected.notFound("회원"));
                return json(200, expected.ok("회원 탈퇴가 완료되었습니다."));
            default:
                return json(501, expected.notMocked);
        }
    };
}

/** 화면용 — 누르고 기다리는 느낌이 나도록 조금 늦게 답한다. 잠든 서버를 보려면 NEXT_PUBLIC_API_MOCK_SLEEP_MS 를 준다 */
export const mockFetch = createMockFetch({
    delayMs: 400,
    sleepMs: Number(process.env.NEXT_PUBLIC_API_MOCK_SLEEP_MS) || 0,
});
