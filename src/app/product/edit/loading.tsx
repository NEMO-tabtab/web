import { LoadingState, PageShell } from "@/components/common";

export default function Loading() {
    return (
        <PageShell>
            <LoadingState label="물건 정보를 여는 중…" />
        </PageShell>
    );
}
