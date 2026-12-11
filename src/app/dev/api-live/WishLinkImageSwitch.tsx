"use client";

import { useEffect, useState } from "react";

import { Checkbox } from "@/components/common/Checkbox";
import { isLinkImageOn, setLinkImageOn } from "@/lib/wish/linkImage";

/** 찜에서 링크의 그림을 보여 줄지(#216). 평소에는 꺼져 있고 여기서만 켠다. 이 기기에만 적용된다 */
export function WishLinkImageSwitch() {
    const [on, setOn] = useState(false);

    useEffect(() => setOn(isLinkImageOn()), []);

    return (
        <div className="sticker mt-4 rounded-nemo bg-cream px-4 py-3">
            <Checkbox
                checked={on}
                onChange={(event) => {
                    const next = event.target.checked;
                    if (setLinkImageOn(next)) setOn(next);
                }}
                label={
                    <span className="min-w-0">
                        <span className="block text-sm font-bold">찜에서 링크의 그림 보기</span>
                        <span className="block text-xs text-ink-soft">
                            링크가 그림 주소면 찜에 그 그림이 보여요. 저장하지 않아서 인터넷이 있어야 해요.
                        </span>
                    </span>
                }
            />
        </div>
    );
}
