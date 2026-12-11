import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AccountActions } from "@/components/account-actions";
import { AuthLayout } from "@/components/auth-layout";
import { InviteAccept } from "@/components/invite-accept";
import { PageLoading } from "@/components/page-loading";
import { buttonVariants } from "@/components/ui/button";
import { getSession } from "@/server/session";

async function Invite({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/.test(token)) notFound();
  const session = await getSession();
  const next = encodeURIComponent("/invite/" + token);

  return (
    <AuthLayout title="Join an organization">
          {session ? <>
            <p className="text-sm text-muted-foreground">You are signed in as {session.user.email}.</p>
            <InviteAccept token={token} />
            <AccountActions name={session.user.name} email={session.user.email} />
          </> : <>
            <p className="text-sm text-muted-foreground">Use the email address that received the invitation.</p>
            <Link className={buttonVariants()} href={"/sign-in?next=" + next}>Sign in</Link>
            <Link className={buttonVariants({ variant: "outline" })} href={"/sign-up?next=" + next}>Create an account</Link>
          </>}
    </AuthLayout>
  );
}

export default function InvitePage(props: PageProps<"/invite/[token]">) {
  return <Suspense fallback={<PageLoading label="Loading invitation" fullPage />}><Invite {...props} /></Suspense>;
}
