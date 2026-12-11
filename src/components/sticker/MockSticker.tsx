import { NemoSymbol } from "@/components/nemo/Nemo";
import { NemoCapsule } from "@/components/nemo/NemoCapsule";
import { cn } from "@/lib/cn";
import { mockDesign } from "@/lib/sticker/mockDesigns";

/**
 * 등록된 그림이 없을 때 칸을 채우는 캐릭터 시안. 점선 테두리로 "진짜 사진이 아니라 시안"임을 드러낸다.
 * 칸의 크기에 맞춰 늘고 줄어든다(그림 크기는 CSS 로 정한다).
 */
export function MockSticker({ seed, faded = false, className }: { seed: string; faded?: boolean; className?: string }) {
    const design = mockDesign(seed);
    return (
        <div
            className={cn(
                "absolute inset-[9%] flex items-center justify-center rounded-full border-2 border-dashed border-ink bg-paper",
                faded && "opacity-45",
                className,
            )}
        >
            {design.kind === "nemo" ? (
                <NemoSymbol expression={design.expression} className="h-[74%] w-[74%]" />
            ) : (
                <NemoCapsule expression={design.expression} className="h-[78%] w-[78%]" />
            )}
        </div>
    );
}
