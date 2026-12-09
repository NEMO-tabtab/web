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
    applied: { title: "앱에 붙임", description: "앱 화면에 붙였고 시험 화면은 지웠어요." },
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
        issue: 380,
        title: "누끼 잣대(굿즈 시험 사진 세트)와 개선 방법 비교, MobileSAM으로 직접 오리기",
        status: "testing",
        now: "시험 화면을 올렸어요. 시험 사진은 저장소에 없어서, 시험할 사진을 모아 정답 모양과 함께 골라 돌려 봐야 해요.",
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
        now: "시험 화면을 올렸어요. 같은 샘플 화면의 모서리를 바꿔 보고, 손글씨형이 긴 목록에서 버벅이지 않는지 휴대폰에서 재 봐야 해요.",
        checks: [
            "지금 / 정리한 둥글기 / 손글씨형 중 어느 쪽이 더 정돈돼 보이고 서비스 분위기에 맞는지",
            "손글씨형의 흔들리는 선이 글자와 함께 있을 때 지저분하지 않은지",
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
        status: "testing",
        now: "시험 화면을 올렸어요. 예시 데이터로 모양과 속도를 휴대폰에서 봐야 해요.",
        checks: [
            "좁은 화면에서 한 줄에 몇 칸이 들어가고 종류 이름이 읽히는지",
            "종류가 150개여도 스크롤과 그리기가 느려지지 않는지",
            "스티커·사진·그림 없음이 섞여도 어울리는지",
            "‘앨범 칸’과 ‘체크무늬 칸’ 중 어느 쪽이 나은지",
            "그림이 없는 종류를 채운 캐릭터 시안이 어울리는지",
            "가게의 가챠 리스트(기기 목록·기기 상세)에 스티커를 쓰는 방법 A·B 중 무엇이 나은지",
            "한 시리즈에 몇 칸까지 보여 주고 나머지를 ‘외 n종’으로 접을지",
        ],
        writes: false,
        hasPage: true,
        pr: 322,
    },
];
