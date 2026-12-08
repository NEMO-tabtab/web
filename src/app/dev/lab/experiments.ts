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
        issue: 352,
        title: "설명을 끄고도 쓸 수 있는지 — 설명 끄기 모드",
        status: "testing",
        now: "시험 화면과 설명 끄기 모드를 올렸어요(설명 14곳에 표지를 달았어요). 휴대폰에서 사람에게 과제를 시켜 보고, 설명이 없어도 끝내는지 봐야 해요.",
        checks: [
            "시험 화면에서 ‘끄기’를 고르면 화면 부제·구역 부제·빈 화면 안내·입력 칸 힌트가 앱 전체에서 사라지고, ‘전체’로 되돌리면 돌아오는지",
            "과제 6개를 앱을 처음 보는 사람에게 시켰을 때 5명 중 4명이 처음 누른 곳이 맞고 90초 안에 끝내는지(통과 기준은 제안이고 정해지지 않았어요)",
            "설명이 없어서 처음 멈칫한 곳이 어디인지(말로 나온 헷갈림을 그대로 이슈에 적기)",
            "‘최소’(조작·입력 방법만 남김)가 ‘끄기’보다 나은지",
            "개인정보·AI 전송·공유·삭제 고지와 오류 문구가 ‘끄기’에서도 그대로 보이는지",
        ],
        writes: false,
        hasPage: true,
        pr: 358,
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
