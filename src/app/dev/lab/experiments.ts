/*
 * 실험 목록(#320). `/dev/lab` 이 이 목록을 그린다.
 *
 * 실험으로 정한 기능은 앱 화면에 붙이기 전에 시험 화면에서 먼저 확인한다. 규칙과 순서는 docs/experiments.md.
 * 실험을 시작하면 여기에 한 줄을 더하고, 상태가 바뀔 때마다 여기만 고친다.
 * 이 저장소와 화면은 공개된다 — 개인 사진, 서버의 약점, 비공개 저장소의 내용은 적지 않는다.
 */

export const STATUSES = {
    testing: { title: "시험 중", description: "시험 화면에서 확인하고 있어요. 앱 화면에는 아직 붙지 않았어요." },
    verified: { title: "확인됨", description: "시험을 통과했어요. 앱 화면에 붙이는 PR을 기다려요." },
    applied: {
        title: "앱에 붙임",
        description: "앱 화면에 붙였어요. 시험 화면은 지우고, 남겨 두기로 한 것만 열어 볼 수 있어요.",
    },
    dropped: { title: "접음", description: "쓰지 않기로 했어요. 까닭은 이슈에 있어요." },
} as const;

export type ExperimentStatus = keyof typeof STATUSES;

/** 위에서부터 보여 주는 순서 */
export const STATUS_ORDER: readonly ExperimentStatus[] = ["testing", "verified", "applied", "dropped"];

export interface Experiment {
    /** 실험으로 정한 이슈 번호. 시험 화면의 주소(`/dev/lab/<번호>`)에도 쓴다 */
    issue: number;
    title: string;
    status: ExperimentStatus;
    /** 지금 어디까지 왔는지 */
    now: string;
    /** 휴대폰에서 확인할 것. 시험 중·확인됨이면 한 줄 이상 */
    checks: readonly string[];
    /** 시험 화면이 데이터를 바꾸거나 밖으로 보내는가. 그러면 미리보기 배포에서만 열린다 */
    writes: boolean;
    /** `src/app/dev/lab/<issue>/page.tsx` 가 있는가. 앱에 붙이거나 접으면 지운다 */
    hasPage: boolean;
    /** 앱에 붙인 뒤에도 시험 화면을 남긴다 — 사용자가 남겨 달라고 한 것만(E5의 예외) */
    keepPage?: boolean;
    /** 시험 화면 PR(시험 중·확인됨)이나 앱에 붙인 PR(앱에 붙임) */
    pr?: number;
}

/** 시험 화면의 주소. 없으면 null */
export function labPath(experiment: Pick<Experiment, "issue" | "hasPage">): string | null {
    return experiment.hasPage ? `/dev/lab/${experiment.issue}` : null;
}

/** 실험이 끝날 때까지 밟는 순서 */
export const FLOW: readonly { title: string; detail: string }[] = [
    { title: "이슈에서 실험으로 정해요", detail: "제목에 '실험'을 넣고, 무엇을 확인하면 되는지 적어요." },
    {
        title: "시험 화면 PR을 먼저 올려요",
        detail: "/dev/lab/<이슈 번호> 주소에 시험 화면을 만들고 이 목록에 '시험 중'으로 올려요. 앱 화면은 건드리지 않아요. 머지하면 운영 앱에는 숨겨진 채 나가요.",
    },
    {
        title: "휴대폰에서 확인해요",
        detail: "읽기만 하는 화면은 이 기기의 개발자 메뉴로 열어요. 데이터를 바꾸거나 밖으로 보내는 화면은 Vercel 미리보기에서만 열려요.",
    },
    { title: "결과를 이슈에 적어요", detail: "통과하면 '확인됨', 아니면 '접음'으로 바꿔요." },
    {
        title: "앱 화면 PR을 따로 올려요",
        detail: "앱에 붙이고, 시험 화면을 지우고, '앱에 붙임'으로 바꿔요.",
    },
];

export const EXPERIMENTS: readonly Experiment[] = [
    {
        issue: 464,
        title: "읽기 쉬운 글꼴 — 지금(개구)과 후보를 나란히 보기",
        status: "applied",
        now: "앱에 붙였어요. 제목과 큰 버튼은 개구 그대로이고, 그 밖의 글자는 나눔스퀘어라운드예요('섞기'). 시험 화면은 지웠어요.",
        checks: [],
        writes: false,
        hasPage: false,
        pr: 471,
    },
    {
        issue: 462,
        title: "사진을 꾹 누르면 그 물건이 떠올라 스티커가 되기 (아이폰의 스티커 만들기처럼)",
        status: "applied",
        now: "앱에 붙였어요. 누끼 창을 열면 '꾹 눌러 오리기'이고, '알아서 오리기'와 '그려서 오리기'는 아래 버튼이에요. 시험 화면은 지웠어요.",
        checks: [],
        writes: false,
        hasPage: false,
        pr: 463,
    },
    {
        issue: 389,
        title: "글꼴을 개구 하나로 — 한글·금액·숫자도 손글씨로, 숫자는 자릿수 칸에 맞추기",
        status: "applied",
        now: "앱에 붙였어요. 글꼴은 개구 하나이고 고딕은 쓰지 않아요. 금액·수치는 숫자를 자릿수 칸에 맞춰 그려요. 시험 화면은 지웠어요.",
        checks: [],
        writes: false,
        hasPage: false,
        pr: 455,
    },
    {
        issue: 387,
        title: "등록·수정을 저장하는 순간의 짧은 움직임",
        status: "applied",
        now: "'네모 끄덕'으로 정해 앱에 붙였어요. 등록·수정을 저장하면 네모가 올라와 꾸벅한 뒤 목록으로 넘어가요. 다른 움직임과 견줄 수 있게 시험 화면은 남겨 뒀어요.",
        checks: [],
        writes: false,
        hasPage: true,
        keepPage: true,
        pr: 454,
    },
    {
        issue: 380,
        title: "누끼 잣대(굿즈 시험 사진 세트)와 개선 방법 비교, MobileSAM으로 직접 오리기",
        status: "testing",
        now: "시험 화면을 올렸어요. 눌러서 오리기(MobileSAM)는 앱의 누끼 고치기 창에 붙였어요(#386). 이 화면은 방법을 점수로 견주는 잣대로 남아 있어요. 시험 사진은 저장소에 없어서, 시험할 사진을 모아 정답 모양과 함께 골라 돌려 봐야 해요.",
        checks: [
            "굿즈 종류별(아크릴, 털 있는 인형, 피규어, 키링 고리, 카드, 캔뱃지, 키캡) 사진으로 지금 방식이 어디서 틀리는지",
            "확대해 다시 보기·조각 남기기·구멍 메우기·가장자리 다듬기가 지금 방식보다 점수가 오르는지(IoU, 가장자리 F)",
            "점수가 오른 방법이 휴대폰에서 걸리는 시간이 참을 만한지",
            "MobileSAM으로 눌러서 오릴 때 사진 읽기가 휴대폰에서 몇 초 걸리는지, 한 번 눌러 물건 전체가 나오는지(후보 4번)",
            "MobileSAM이 아크릴·털 인형·가는 고리에서 지금 방식보다 나은지, 넘치는 곳을 '빼기'로 고칠 수 있는지",
            "결과 표를 복사해 이슈(#380)에 붙일 수 있는지",
        ],
        writes: false,
        hasPage: true,
    },
    {
        issue: 390,
        title: "중간색을 더하고 순수한 흰색·검정을 부드럽게 — 글자 대비 4.5:1 확인",
        status: "applied",
        now: "제안 A(살짝)를 앱에 붙였어요. 글자 대비는 자동 시험이 지켜요. 제안 B(분명히)로 바꿀지는 디자인 시스템 문서의 ‘정하지 못한 것’에 있어요.",
        checks: [],
        writes: false,
        hasPage: false,
        pr: 456,
    },
    {
        issue: 337,
        title: "중복을 아크릴 키링 더미로 쌓아 3D로 돌려 보기",
        status: "testing",
        now: "시험 화면을 올렸어요. 휴대폰에서 쌓이는 모습과 돌릴 때의 부드러움을 봐야 해요.",
        checks: [
            "쏟아져 쌓이는 모습과 더미의 모양이 자연스러운지",
            "S10급 휴대폰에서 150개를 돌릴 때 끊기지 않는지(화면의 ‘초당 그림 수’, ‘해상도 배율’ 확인)",
            "‘가볍게’와 ‘예쁘게’의 모양 차이가 받아들일 만한지",
            "물건 모양 그대로 오린 키링으로 읽히는지",
            "쌓는 데 걸리는 시간과 기기 발열이 참을 만한지",
        ],
        writes: false,
        hasPage: true,
        pr: 338,
    },
    {
        issue: 391,
        title: "둥근 모서리 정리 예시와 손글씨형 테두리",
        status: "testing",
        now: "손글씨형 테두리를 ‘조금 더 삐뚤게’ 고쳐 다시 올렸어요(2026-12-10 의견). ‘삐뚤기’를 지금 정도·조금 더·많이로 바꿔 보며 어디까지가 서비스에 맞는지, 긴 목록에서 버벅이지 않는지 휴대폰에서 봐야 해요.",
        checks: [
            "지금 / 정리한 둥글기 / 손글씨형 중 어느 쪽이 더 정돈돼 보이고 서비스 분위기에 맞는지",
            "손글씨형의 흔들리는 선이 글자와 함께 있을 때 지저분하지 않은지",
            "‘삐뚤기’를 ‘조금 더’에 두었을 때 선이 글자와 함께 있어도 지저분하지 않은지, ‘많이’는 어디서부터 거슬리는지",
            "‘성능 재 보기’에서 손글씨형(특히 120줄)의 ‘초당’이 지금과 큰 차이가 없는지, ‘끊김’이 늘지 않는지",
            "‘손글씨형’과 ‘손글씨형(가벼운)’의 모양과 성능 차이가 선택에 영향을 주는지",
        ],
        writes: false,
        hasPage: true,
        pr: 427,
    },
    {
        issue: 326,
        title: "빠른 등록에서 앱 안 카메라로 연속 촬영",
        status: "testing",
        now: "시험 화면을 올렸어요. 설치한 앱과 휴대폰 브라우저에서 카메라가 열리고 연속으로 찍히는지 봐야 해요.",
        checks: [
            "카메라 켜기를 누르면 권한을 묻고, 허락하면 뒤쪽 카메라 화면이 뜨는지(안드로이드 앱, 홈 화면에 추가한 앱, 브라우저 각각)",
            "30장을 이어서 찍어도 느려지거나 앱이 꺼지지 않는지(한 장에 걸리는 시간과 전체 크기를 봐요)",
            "찍은 사진의 크기와 화질이 기본 카메라 앱으로 찍은 것과 크게 다르지 않은지",
            "홈으로 나갔다 돌아왔을 때 카메라가 이어지는지, 아니면 꺼지는지(상태 줄의 live·ended)",
            "권한을 거절했을 때 알아볼 말이 나오는지",
        ],
        writes: false,
        hasPage: true,
        pr: 332,
    },
    {
        issue: 392,
        title: "캐릭터를 쓴 지도 핀",
        status: "testing",
        now: "시험 화면을 올렸어요. 지금 핀과 캐릭터 핀 세 가지를 같은 가짜 지도 위에서 휴대폰으로 견줘야 해요.",
        checks: [
            "캐릭터 핀이 이름만 적힌 핀보다 덜 복잡해 보이는지(특히 ‘붐빌 때’ 배치)",
            "가 본 곳 / 안 가 본 곳 / 찜한 시리즈가 있는 곳이 핀의 모양과 표정만으로 구분되는지",
            "이름을 ‘눌렀을 때만’ 또는 ‘확대했을 때만’ 보이게 해도 가게를 찾을 수 있는지",
            "지도 색을 회색으로 낮추면 핀이 먼저 눈에 띄는지",
            "손가락으로 누르기 쉬운 크기인지(핀 크기 36~44px)",
        ],
        writes: false,
        hasPage: true,
        pr: 430,
    },
    {
        issue: 325,
        title: "AI 모델 두 개의 물건 인식 비교",
        status: "testing",
        now: "시험 화면을 올렸어요. 시험용 배포에 AI 키를 넣은 뒤, 정답을 아는 사진으로 두 모델의 답을 견줘야 해요.",
        checks: [
            "사진 20장 안팎으로 가벼운 모델과 높은 모델 가운데 어느 쪽이 더 많이 맞히는지",
            "높은 모델이 더 느리다면 얼마나 느린지(평균 시간)",
            "물건만 오려 보낼 때와 그냥 보낼 때 정답률이 얼마나 다른지",
            "'모르겠대요'와 '틀림' 가운데 어느 쪽이 더 많은지 — 틀리는 것이 모르는 것보다 나쁘다",
        ],
        writes: true,
        hasPage: true,
        pr: 331,
    },
    {
        issue: 285,
        title: "시리즈별 보기를 종류별 스티커 칸으로",
        status: "applied",
        now: "앱에 붙였어요. 시리즈별 보기는 종류마다 스티커 한 칸이고, 가게의 기기를 열면 시리즈의 모든 종류가 칸으로 나와요. 시험 화면은 지웠어요.",
        checks: [],
        writes: false,
        hasPage: false,
        pr: 322,
    },
];
