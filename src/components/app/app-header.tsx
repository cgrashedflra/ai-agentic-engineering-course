"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogoMark } from "@/components/landing/site-header";
import { signOut, useSession } from "@/lib/auth-client";

const linkClass =
  "inline-flex min-h-11 items-center rounded-full px-4 text-body-small font-bold text-ink transition-colors hover:bg-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink";

export function AppHeader() {
  const router = useRouter();
  const { data: session } = useSession();
  const user = session?.user;

  async function onSignOut() {
    await signOut();
    router.refresh();
    router.push("/");
  }

  return (
    <header className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          aria-label="Review It home"
          className="inline-flex min-h-11 shrink-0 items-center gap-3 rounded-full focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <LogoMark className="h-10 w-10" />
          <span className="text-heading-3 font-bold text-ink">Review It</span>
        </Link>

        <nav aria-label="Your links" className="flex flex-wrap items-center gap-2">
          <Link href="/links" className={linkClass}>
            My links
          </Link>
          <Link
            href="/links/new"
            className="inline-flex min-h-11 items-center rounded-full bg-brand-amber px-5 text-body-small font-bold text-ink transition-colors hover:bg-brand focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Create link
          </Link>
          {user ? (
            <>
              <span className="hidden max-w-40 truncate px-2 text-body-small font-bold text-ink md:inline">
                {user.name}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-surface px-5 text-body-small font-bold text-ink shadow-sm transition-colors hover:bg-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                Sign out
              </button>
            </>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
