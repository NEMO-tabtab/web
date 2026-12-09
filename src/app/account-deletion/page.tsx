import type { Metadata } from "next";

import { PageHeader, PageShell, Section } from "@/components/common";
import { ACCOUNT_DELETION_CONTACT, EXTERNAL_LINK_PROPS, LEGAL_DOCS } from "@/lib/legal";

import { DeletionPanel } from "./DeletionPanel";

export const metadata: Metadata = {
    title: "계정 삭제 안내 — NEMO",
    description: "NEMO 계정을 삭제(회원 탈퇴)하는 방법과, 지워지는 것·남는 것을 알려 드려요.",
};

const privacyPolicy = LEGAL_DOCS.find((doc) => doc.key === "privacy");

/**
 * 계정 삭제 안내(#317). Google Play 가 앱이 아닌 웹에서도 계정 삭제를 요청할 수 있는 주소를 요구해서 만든 화면이다.
 * 로그인 없이 읽을 수 있고, 로그인한 사람은 여기서 바로 탈퇴한다.
 * 서버가 탈퇴 때 지우는 범위를 단정하지 않는다 — 확인된 것(계정은 30일 뒤)까지만 적는다.
 */
export default function AccountDeletionPage() {
    return (
        <PageShell className="space-y-8">
            <PageHeader title="계정 삭제 안내" description="NEMO(네모)의 계정을 삭제하는 방법이에요." />

            <Section title="삭제하는 방법" titleClassName="scribble">
                <ol className="list-decimal space-y-1 pl-5 text-sm">
                    <li>NEMO 앱이나 웹에서 로그인해요.</li>
                    <li>마이 화면의 &lsquo;계정&rsquo;에서 &lsquo;회원 탈퇴&rsquo;를 눌러요.</li>
                    <li>안내를 읽고 확인한 뒤 &lsquo;탈퇴하기&rsquo;를 눌러요.</li>
                </ol>
                <p className="text-sm text-ink-soft">이 화면에서 로그인한 상태라면 아래에서 바로 탈퇴할 수 있어요.</p>
                <DeletionPanel />
            </Section>

            <Section title="지워지는 것과 남는 것" titleClassName="scribble">
                <dl className="space-y-3">
                    <div>
                        <dt className="text-[13px] font-bold">지워지는 것</dt>
                        <dd className="text-sm">
                            계정은 탈퇴한 날부터 30일 뒤에 지워져요. 그 전에도 이 아이디로는 로그인할 수 없어요.
                        </dd>
                    </div>
                    <div>
                        <dt className="text-[13px] font-bold">남는 것</dt>
                        <dd className="text-sm">
                            이 기기에 기록한 물건과 사진은 기기에 저장돼 있어서 지워지지 않아요. 탈퇴한 뒤에도 로그인
                            없이 쓸 수 있어요.
                        </dd>
                    </div>
                </dl>
            </Section>

            <Section title="로그인할 수 없다면" titleClassName="scribble">
                {ACCOUNT_DELETION_CONTACT ? (
                    <div className="space-y-1 text-sm">
                        <p>
                            아이디나 비밀번호를 잊어 로그인할 수 없다면 아래로 계정 삭제를 요청해 주세요. 가입할 때 쓴
                            아이디를 함께 알려 주세요.
                        </p>
                        <p>
                            <a
                                href={ACCOUNT_DELETION_CONTACT.href}
                                className="font-bold text-ink underline underline-offset-4"
                            >
                                {ACCOUNT_DELETION_CONTACT.label}
                            </a>
                        </p>
                    </div>
                ) : (
                    <p className="text-sm">아이디나 비밀번호를 잊어 로그인할 수 없을 때의 문의 방법은 준비 중이에요.</p>
                )}
            </Section>

            {privacyPolicy && (
                <p className="text-sm text-ink-soft">
                    개인정보를 어떻게 다루는지는{" "}
                    <a
                        href={privacyPolicy.href}
                        {...EXTERNAL_LINK_PROPS}
                        className="font-bold text-ink underline underline-offset-4"
                    >
                        {privacyPolicy.label}
                        <span className="sr-only"> (새 창에서 열림)</span>
                    </a>
                    에서 볼 수 있어요.
                </p>
            )}
        </PageShell>
    );
}
