"use client";

import { useState } from "react";
import Image from "next/image";

import { MockSticker } from "@/components/sticker/MockSticker";
import { cn } from "@/lib/cn";
import { useObjectUrl } from "@/lib/db/hooks";

export interface WishArtProps {
    /** 같은 찜에는 늘 같은 얼굴이 나오게 하는 열쇠 */
    seed: string;
    /** 넣어 둔 그림. 없으면 null */
    image: Blob | null;
    /** 정리된 참고 링크. 없으면 빈 문자열 */
    link: string;
    /** 개발자 메뉴에서 링크의 그림 보기를 켠 기기인가 */
    showLinkImage: boolean;
    alt: string;
    className?: string;
}

/**
 * 찜의 그림 칸. 넣어 둔 그림 → (켠 기기면) 링크의 그림 → 네모·동글의 얼굴 순서로 채운다.
 * 링크가 그림 주소가 아니거나 불러오지 못하면 얼굴로 돌아간다.
 */
export function WishArt({ seed, image, link, showLinkImage, alt, className }: WishArtProps) {
    const stored = useObjectUrl(image);
    const [failedLink, setFailedLink] = useState("");
    const remote = !image && showLinkImage && link && link !== failedLink ? link : "";
    const src = stored ?? remote;

    return (
        <span className={cn("relative block shrink-0 overflow-hidden rounded-nemo bg-sand", className)}>
            {src ? (
                <Image
                    key={src}
                    src={src}
                    alt={alt}
                    fill
                    sizes="96px"
                    // 기기에 든 그림과 바깥 주소의 그림이라 서버에서 줄여 줄 수 없다
                    unoptimized
                    // 그림을 내주는 쪽에 어느 앱에서 불렀는지 알리지 않는다
                    referrerPolicy="no-referrer"
                    className="object-cover"
                    onError={() => {
                        if (remote) setFailedLink(remote);
                    }}
                />
            ) : (
                <MockSticker seed={seed} />
            )}
        </span>
    );
}
