/*
 * 시험 화면이 쓰는 견본 물건(#484). 사용자의 기록이 아니라 여기서 지어낸 것이다(docs/experiments.md E4).
 * 사진은 앱에서 사진이 없는 칸을 채우는 캐릭터 시안(MockSticker)으로 대신한다.
 */

export interface Sample {
    id: string;
    name: string;
    series: string;
    price: number;
}

export const SAMPLES: readonly Sample[] = [
    { id: "s01", name: "졸린 곰 피규어", series: "별잠 친구들", price: 3500 },
    { id: "s02", name: "달토끼 아크릴 키링", series: "달토끼 마을", price: 4000 },
    { id: "s03", name: "미니 라면 마그넷", series: "야식 클럽", price: 3000 },
    { id: "s04", name: "구름 고양이 캔뱃지", series: "구름 산책", price: 2500 },
    { id: "s05", name: "우주 오리 스티커팩", series: "별빛 연못", price: 2000 },
    { id: "s06", name: "도넛 햄스터 마스코트", series: "간식 요정", price: 4500 },
    { id: "s07", name: "비 오는 날 개구리", series: "장마 일기", price: 3500 },
    { id: "s08", name: "숲속 다람쥐 열쇠고리", series: "도토리 상점", price: 4000 },
    { id: "s09", name: "푸딩 펭귄 피규어", series: "간식 요정", price: 5000 },
    { id: "s10", name: "솜사탕 양 인형", series: "구름 산책", price: 6000 },
    { id: "s11", name: "한밤 부엉이 캔뱃지", series: "별잠 친구들", price: 2500 },
    { id: "s12", name: "딸기 고래 아크릴 스탠드", series: "바다 소풍", price: 5500 },
];

/** 앞에서부터 `count`개. 샘플보다 많이 달라고 하면 샘플 수만큼만 준다 */
export function pickSamples(count: number): Sample[] {
    return SAMPLES.slice(0, Math.max(0, Math.min(count, SAMPLES.length)));
}

/** 물건 수를 고르는 칸. 0과 1은 비었을 때와 하나뿐일 때의 모습을 보려는 것이다 */
export const COUNT_CHOICES = [0, 1, 2, 5, 8, 12] as const;
