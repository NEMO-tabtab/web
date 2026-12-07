import { Text } from "@/components/common";

/**
 * 사용 통계로 무엇을 보내고 무엇은 보내지 않는지 알리는 글(#370, 결정 기록 0016).
 * 묻는 창과 마이 화면이 같은 글을 쓴다. 고지라서 줄이지 않는다(#346).
 */
export function StatsNotice() {
    return (
        <div className="space-y-2">
            <Text size="sm">
                어떤 기능을 얼마나 쓰는지 숫자만 보내요. 앱을 열었는지, 물건을 저장했는지, 내놓기를 썼는지 같은
                것이에요.
            </Text>
            <Text size="sm" tone="muted">
                물건 이름·사진·가격·메모·위치는 보내지 않고, 계정과도 연결하지 않아요. 마이에서 언제든 끌 수 있어요.
            </Text>
        </div>
    );
}
