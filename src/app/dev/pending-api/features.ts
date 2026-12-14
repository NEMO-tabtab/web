/*
 * 아직 서버에 연결하지 않은 기능과 진행 방법(#314). `/dev/pending-api` 가 이 목록을 그린다.
 *
 * 2026-12-02 의 서버 공개 명세(/v3/api-docs)와 main 코드를 보고 적었다. 연결하거나 명세가 바뀌면 여기만 고친다.
 * 이 저장소와 화면은 공개된다 — 서버의 약점이나 비공개 저장소의 내용은 적지 않는다.
 */

export const CHECKED_AT = "2026-12-02";

export const STATUSES = {
    "app-ready": { title: "앱은 준비됨", description: "화면이나 계산은 만들었고 서버를 기다려요." },
    "api-unused": { title: "서버에 API 있음", description: "공개 명세에는 있는데 앱이 아직 쓰지 않아요." },
    "api-needed": { title: "API부터 필요", description: "서버 API를 새로 정해야 해요. 아래 주소는 제안이에요." },
    temporary: { title: "임시로 연결", description: "지금은 다른 곳에 붙어 있고 나중에 서버로 옮겨요." },
} as const;

export type PendingStatus = keyof typeof STATUSES;

export const ENDPOINT_STATES = {
    spec: "명세에 있음",
    missing: "명세에 없음",
    proposed: "제안",
    vercel: "Vercel 함수",
} as const;

export interface Endpoint {
    method: "GET" | "POST" | "PUT" | "DELETE";
    path: string;
    state: keyof typeof ENDPOINT_STATES;
}

export interface Step {
    who: "앱" | "백엔드" | "함께" | "팀";
    text: string;
}

export interface PendingFeature {
    id: string;
    status: PendingStatus;
    title: string;
    /** 지금 어떤 상태인지 */
    now: string;
    endpoints: readonly Endpoint[];
    /** 진행 순서 */
    steps: readonly Step[];
    /** web 저장소의 이슈 번호 */
    issues: readonly number[];
    /** 참고한 바깥 문서 */
    link?: { label: string; href: string };
    /** 서버 없이 화면에서 미리 해 볼 수 있는 것 */
    preview?: "approval";
}

/** 어느 기능이든 서버에 붙일 때 밟는 순서 */
export const COMMON_STEPS: readonly string[] = [
    "요청·응답 모양을 먼저 정해 src/lib/api 에 형식(zod)으로 적어요. 응답이 달라도 화면이 깨지지 않게 해요.",
    "모의 서버(src/lib/api/mock.ts)에 같은 응답을 넣고 화면부터 만들어요(#117에서 쓴 방식).",
    "백엔드가 올리면 API 연결 확인 화면에 조회 함수를 더해 확인해요(읽기만).",
    "화면에 붙여요. 서버 통신은 위험 영역이라 다른 한 명의 승인을 받아요.",
];

export const ORDER: readonly { title: string; why: string }[] = [
    { title: "본인 확인 방식 정리 (#97 3-1)", why: "서버에 무언가를 쓰거나 내 것을 읽는 기능의 선행이에요." },
    { title: "바코드 정보 공유", why: "앱은 끝났고 서버에 주소만 있으면 돼요." },
    { title: "기록 올리기 켜기", why: "만들어 둔 것을 확인하고 켜요." },
    { title: "내 정보·탈퇴", why: "계정을 만들 수 있는 앱이라 지우는 길이 있어야 해요." },
    { title: "올린 기록 고치기·지우기·내려받기", why: "올리기만 되면 기기와 계정이 어긋나요." },
    { title: "사용자 심사 → 내 개수 API → 업적 화면", why: "심사가 있어야 통과 업적을 얻을 수 있어요." },
    { title: "공용 카탈로그, 지점별 목록, 내부 지도", why: "심사 흐름을 다시 써요." },
    { title: "소셜 로그인, 알림, AI 옮기기", why: "필요해질 때 해요." },
];

export const PENDING_FEATURES: readonly PendingFeature[] = [
    {
        id: "barcode-share",
        status: "app-ready",
        title: "못 찾은 바코드 정보 공유",
        now: "앱은 만들었어요(PR #206). 공유에 동의하면 서버에 올리는데, 공개 명세에 올리는 주소가 없어 실패할 것으로 보여요(실제로 보내 확인하지는 않았어요).",
        endpoints: [
            { method: "GET", path: "/api/barcode/{barcode}", state: "spec" },
            { method: "POST", path: "/api/barcode/insert", state: "missing" },
        ],
        steps: [
            { who: "팀", text: "로그인한 사용자만 올리게 할지 정하기" },
            { who: "백엔드", text: "등록 API를 운영에 배포" },
            { who: "앱", text: "실제 서버에 올리고 다시 조회해 확인" },
        ],
        issues: [128],
    },
    {
        id: "upload",
        status: "app-ready",
        title: "로그인하면 기기 기록 올리기",
        now: "만들고 꺼 두었어요(NEXT_PUBLIC_PRODUCT_UPLOAD). 이름·사진·메모·보관 장소·바코드·가격·개수·상태·브랜드·시리즈·종류·구매일·구매처를 올려요. 저장하면 잠시 뒤 올라가요(#491).",
        endpoints: [{ method: "POST", path: "/api/product", state: "spec" }],
        steps: [
            { who: "팀", text: "결정 기록 0012의 '켜기 전에 필요한 것' 갖추기 (본인 확인, 처리방침 #186)" },
            { who: "함께", text: "실제 계정으로 올려 확인" },
            { who: "앱", text: "Vercel 환경변수를 넣고 다시 배포해 켜기" },
            { who: "함께", text: "카테고리를 서버의 카테고리와 맞추는 방법 정하기 (#491)" },
            { who: "앱", text: "올리는 동안 진행 상황 보여 주기 (#308)" },
        ],
        issues: [97, 308, 311],
    },
    {
        id: "usage-stats",
        status: "app-ready",
        title: "사용 통계 보내기",
        now: "만들고 꺼 두었어요(NEXT_PUBLIC_STATS_ENABLED, PR #373~#375). 처음 한 번 묻고 동의하면 정해진 항목만 익명으로 보내요. 서버에 받는 곳이 없어요.",
        endpoints: [{ method: "POST", path: "/api/stats/events", state: "proposed" }],
        steps: [
            { who: "백엔드", text: "받는 곳과 표 만들기. 형식은 docs/stats-api.md (서버 저장소 이슈 api#11)" },
            { who: "팀", text: "결정 기록 0016의 '켜기 전에 필요한 것' 갖추기 (처리방침 #186, Play 데이터 보안 양식)" },
            { who: "함께", text: "설정을 켠 환경에서 실제 서버로 보내 확인" },
            { who: "앱", text: "Vercel 환경변수를 넣고 다시 배포해 켜기" },
        ],
        issues: [368, 369, 370, 371],
    },
    {
        id: "approval-achievement",
        status: "app-ready",
        title: "심사 통과 업적",
        now: "규칙표와 계산에 넣었어요(#313). 통과 수를 줄 서버가 없어 앱에서는 '모름'이고, 업적을 보여 주는 화면도 아직 없어요.",
        endpoints: [{ method: "GET", path: "/api/point/counts", state: "proposed" }],
        steps: [
            { who: "백엔드", text: "사용자 심사 API 만들기 (아래 '사용자 심사')" },
            {
                who: "백엔드",
                text: "내 개수 API 하나로 바코드·초대·심사 통과 수 주기 { barcodes, invites, approvals }",
            },
            { who: "앱", text: "얻은 업적을 기기에 저장 (#182, 저장 구조 새 버전)" },
            { who: "앱", text: "마이에 업적 화면 (#183)" },
            { who: "앱", text: "마이를 열 때 한 번 받아 계산에 넣기" },
        ],
        issues: [303, 313, 182, 183],
        preview: "approval",
    },
    {
        id: "point-counts",
        status: "app-ready",
        title: "포인트의 바코드·초대 수",
        now: "규칙표에는 있지만 서버에서 받지 않아요.",
        endpoints: [{ method: "GET", path: "/api/point/counts", state: "proposed" }],
        steps: [
            { who: "백엔드", text: "바코드 공유가 먼저, 그다음 내 개수 API와 추천 코드" },
            { who: "앱", text: "추천 코드 보여 주기와 가입할 때 입력 (#185)" },
        ],
        issues: [185],
    },
    {
        id: "product-sync",
        status: "api-unused",
        title: "올린 기록 고치기·지우기·내려받기",
        now: "앱은 새 기록을 올리기만 해요(그것도 꺼 둔 상태).",
        endpoints: [
            { method: "PUT", path: "/api/product", state: "spec" },
            { method: "DELETE", path: "/api/product/{productIdx}", state: "spec" },
            { method: "POST", path: "/api/product/list", state: "spec" },
            { method: "GET", path: "/api/product/{productIdx}", state: "spec" },
        ],
        steps: [
            { who: "백엔드", text: "#97 3-2 (새 번호 돌려주기, 기기 id 함께 저장, 바뀐 것만 주기)" },
            { who: "팀", text: "두 기기에서 같은 기록을 고쳤을 때의 규칙" },
            { who: "앱", text: "수정·삭제 보내기 → 내려받기" },
            { who: "앱", text: "올린 것을 기기에서 지우기는 그 뒤 (#312)" },
        ],
        issues: [97, 312],
    },
    {
        id: "account",
        status: "api-unused",
        title: "내 정보 보기·수정, 서버 로그아웃 (탈퇴는 연결함)",
        now: "탈퇴는 연결했어요(#317). 마이에서 탈퇴하고, 로그인 없이 읽는 안내 주소(/account-deletion)가 있어요. 프로필 수정 화면은 닫아 두었고(#104) 로그아웃은 기기에 저장한 로그인만 지워요.",
        endpoints: [
            { method: "GET", path: "/api/user/{userIdx}", state: "spec" },
            { method: "PUT", path: "/api/user/modify", state: "spec" },
            { method: "POST", path: "/api/user/logout", state: "spec" },
        ],
        steps: [
            { who: "함께", text: "본인 확인 방식과 로그아웃이 무엇을 무효로 하는지 정하기 (#97 3-1)" },
            { who: "앱", text: "src/lib/api 를 거치는 화면으로 다시 열기" },
            {
                who: "백엔드",
                text: "탈퇴 때 서버에서 무엇이 지워지는지 알려 주기 — 알려 주면 탈퇴 창의 안내 문구를 맞춰요(#317, #403)",
            },
            { who: "팀", text: "계정 삭제 요청을 받을 연락처 정하기 — 정하면 안내 화면의 '준비 중'을 바꿔요(#317)" },
        ],
        issues: [317, 97, 104],
        link: {
            label: "Google Play 계정 삭제 요구사항",
            href: "https://support.google.com/googleplay/android-developer/answer/13327111",
        },
    },
    {
        id: "social-login",
        status: "api-unused",
        title: "카카오·구글 로그인",
        now: "앱에 소셜 로그인 버튼이 없어요.",
        endpoints: [
            { method: "GET", path: "/api/user/kakao/login", state: "spec" },
            { method: "GET", path: "/api/user/kakao/callback", state: "spec" },
            { method: "GET", path: "/api/user/google/login", state: "spec" },
            { method: "GET", path: "/api/user/google/callback", state: "spec" },
        ],
        steps: [
            { who: "함께", text: "로그인 뒤 앱으로 돌아와 로그인 정보를 넘기는 방식 정하기" },
            { who: "앱", text: "버튼과 돌아오는 화면" },
            { who: "앱", text: "처음 로그인한 뒤의 '기록 올리기' 묻기 확인" },
        ],
        issues: [97],
    },
    {
        id: "category",
        status: "api-unused",
        title: "카테고리를 서버와 맞추기",
        now: "앱은 자체 카테고리를 써요. 서버 목록은 연결 확인 화면에서만 읽어요.",
        endpoints: [{ method: "GET", path: "/api/category/list", state: "spec" }],
        steps: [
            { who: "팀", text: "앱 카테고리와 서버 카테고리의 대응표 정하기" },
            { who: "앱", text: "기록을 올릴 때 카테고리도 보내기" },
        ],
        issues: [97],
    },
    {
        id: "alarm",
        status: "api-unused",
        title: "알림",
        now: "서버에는 알림 API가 있지만 앱에는 알림 기능이 없어요.",
        endpoints: [{ method: "GET", path: "/api/alarm/list", state: "spec" }],
        steps: [
            { who: "팀", text: "무엇을 알릴지 정하기 (첫 후보: 내 심사 결과)" },
            { who: "함께", text: "푸시를 보낼지, 앱을 열 때 목록만 볼지 정하기" },
        ],
        issues: [303],
    },
    {
        id: "review",
        status: "api-needed",
        title: "사용자 심사 — 등록·심사 요청·심사하기",
        now: "설계 전이에요.",
        endpoints: [
            { method: "POST", path: "/api/review/requests", state: "proposed" },
            { method: "GET", path: "/api/review/requests?status=open", state: "proposed" },
            { method: "POST", path: "/api/review/requests/{id}/votes", state: "proposed" },
            { method: "GET", path: "/api/review/requests/mine", state: "proposed" },
        ],
        steps: [
            { who: "팀", text: "#303의 '먼저 정할 것'(인원·비율·기간·대표 사진)을 정하고 결정 기록 쓰기" },
            { who: "함께", text: "요청·응답 모양 정하기. 한 사람이 한 번만 심사하려면 본인 확인이 먼저예요" },
            { who: "앱", text: "모의 서버로 등록·심사 화면 만들기" },
            { who: "백엔드", text: "기간이 끝나면 통과 또는 운영진 심사로 판정, 운영진 처리" },
            { who: "앱", text: "실제 서버에 연결" },
        ],
        issues: [303, 97],
    },
    {
        id: "catalog",
        status: "api-needed",
        title: "공용 가챠 카탈로그",
        now: "앱에 담긴 파일(public/shops)을 읽고, 팀이 손으로 고쳐요.",
        endpoints: [{ method: "GET", path: "/api/catalog/changes?since=", state: "proposed" }],
        steps: [
            { who: "백엔드", text: "심사를 통과한 시리즈 모으기" },
            { who: "함께", text: "바뀐 것만 내려받는 형식 정하기 (#97 3-5, 3-10)" },
            { who: "앱", text: "받아서 기기에 두기 (오프라인에서도 보이게)" },
        ],
        issues: [97, 237, 305],
    },
    {
        id: "shop-series",
        status: "api-needed",
        title: "지점별로 뽑을 수 있는 가챠 목록",
        now: "지점 정보는 앱에 담긴 파일이고, 내부 지도가 없는 곳은 목록이 없어요.",
        endpoints: [{ method: "GET", path: "/api/shops/{shopId}/series", state: "proposed" }],
        steps: [
            { who: "앱", text: "서버 없이 먼저: 파일에 지점별 시리즈 목록을 담아 보여 주기 (#160)" },
            { who: "함께", text: "사용자 기록으로 목록을 새로 하는 방식 설계 (#194)" },
        ],
        issues: [160, 194],
    },
    {
        id: "indoor-map",
        status: "api-needed",
        title: "내부 지도 사용자 등록",
        now: "내부 지도는 가상 매장 하나뿐이고 만드는 화면이 없어요. 넓히기는 보류 상태예요(결정 기록 0009).",
        endpoints: [{ method: "POST", path: "/api/shops/{shopId}/layouts", state: "proposed" }],
        steps: [
            { who: "팀", text: "0009의 보류를 어디까지 풀지 정하기" },
            { who: "앱", text: "휴대폰에서 만들 수 있는 편집 방식 정하기" },
            { who: "백엔드", text: "올리기 받기. 심사는 '사용자 심사' 흐름을 다시 쓰기" },
        ],
        issues: [306],
    },
    {
        id: "ai",
        status: "temporary",
        title: "AI 이름 제안, 사진으로 칸 채우기",
        now: "Vercel 서버 함수에서 Gemini를 불러요.",
        endpoints: [
            { method: "POST", path: "/api/ai/name-suggestion", state: "vercel" },
            { method: "POST", path: "/api/ai/goods-recognition", state: "vercel" },
        ],
        steps: [
            { who: "팀", text: "18세 미만 조항과 개인정보처리방침 정리 (#275, #186)" },
            { who: "백엔드", text: "같은 주소와 응답 모양으로 만들기 (프롬프트 파일을 가져가요)" },
            { who: "앱", text: "부르는 주소만 바꾸기" },
        ],
        issues: [275, 97],
    },
];
