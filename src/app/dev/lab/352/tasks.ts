/*
 * 설명을 끄고 사람에게 시킬 과제(#352). 대리 시험(#346)과 같은 상황이다.
 * 말은 시키는 사람이 그대로 읽어 준다 — 화면의 이름을 미리 알려 주지 않는 것이 시험의 전부다.
 */

export interface LabTask {
    id: string;
    /** 시키는 사람이 읽어 줄 말. 화면의 낱말(버튼 이름 등)을 쓰지 않는다 */
    say: string;
    /** 시작할 화면 */
    href: string;
    /** 시작 화면의 이름(보는 사람용) */
    from: string;
    /** 끝났다고 볼 때 */
    done: string;
}

export const TASKS: readonly LabTask[] = [
    {
        id: "first",
        say: "앱을 처음 열었어요. 가지고 있는 물건 하나를 기록해 보세요.",
        href: "/",
        from: "홈",
        done: "물건이 하나 저장되어 목록에 보인다",
    },
    {
        id: "quick",
        say: "가챠를 3개 뽑았어요. 이름은 모르니까 일단 사진만 먼저 남겨 두세요.",
        href: "/product/quick",
        from: "빠른 등록",
        done: "사진 3장이 한 번에 기록된다(이름 없이)",
    },
    {
        id: "detail",
        say: "물건 하나를 가격, 보관 장소까지 자세히 기록해 보세요.",
        href: "/product/add",
        from: "자세한 등록",
        done: "자세한 정보가 담긴 물건이 저장된다",
    },
    {
        id: "barcode",
        say: "바코드가 있는 상품의 정보를 바코드로 채워 보세요.",
        href: "/barcode",
        from: "바코드 스캔",
        done: "번호가 정해지고 등록 화면으로 넘어간다",
    },
    {
        id: "shop",
        say: "가챠샵 안의 어떤 기기에 무엇이 들어 있는지 찾아 보세요.",
        href: "/shops",
        from: "지도",
        done: "기기 하나의 안내가 열린다",
    },
    {
        id: "backup",
        say: "휴대폰을 바꿔도 기록이 사라지지 않게 해 두세요.",
        href: "/user-info",
        from: "마이",
        done: "백업 파일을 저장한다",
    },
];

/** 과제마다 관찰하는 것 */
export const OBSERVE: readonly string[] = [
    "처음 누른 곳이 맞았는가(맞음 / 틀림)",
    "끝내기까지 걸린 시간(초)",
    "멈칫하거나 되돌아간 횟수",
    "말로 나온 헷갈림('이게 뭐지?' 같은 말 그대로)",
];
