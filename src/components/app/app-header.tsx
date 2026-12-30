"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ProfileControls } from "@/components/app/profile-controls";
import { LogoMark } from "@/components/landing/site-header";
import { useSession } from "@/lib/auth-client";

const navLinkClass =
  "inline-flex min-h-11 items-center rounded-full px-4 text-body-small font-bold text-ink transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink";

const navLinkIdleClass = `${navLinkClass} hover:bg-warm`;
const navLinkActiveClass = `${navLinkClass} bg-brand-amber hover:bg-brand`;

export function AppHeader() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const user = session?.user;

  const projectsActive =
    pathname === "/projects" ||
    (pathname.startsWith("/projects/") && !pathname.startsWith("/projects/new"));
  const createActive = pathname === "/projects/new" || pathname.startsWith("/projects/new/");

  return (
    <header className="relative z-30 mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          aria-label="Review It home"
          className="inline-flex min-h-11 shrink-0 items-center gap-3 rounded-full focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <LogoMark className="h-10 w-10" />
          <span className="text-heading-3 font-bold text-ink">Review It</span>
        </Link>

        <nav aria-label="Your projects" className="flex flex-wrap items-center gap-2">
          <Link
            href="/projects"
            aria-current={projectsActive ? "page" : undefined}
            className={projectsActive ? navLinkActiveClass : navLinkIdleClass}
          >
            My projects
          </Link>
          <Link
            href="/projects/new"
            aria-current={createActive ? "page" : undefined}
            className={createActive ? navLinkActiveClass : navLinkIdleClass}
          >
            Create project
          </Link>
          {user ? <ProfileControls user={user} /> : null}
        </nav>
      </div>
    </header>
  );
}
