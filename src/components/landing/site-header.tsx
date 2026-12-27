"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { signOut, useSession } from "@/lib/auth-client";

const navLinkClass =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full px-1 text-[17px] font-medium leading-6 text-ink transition-colors hover:text-brand-secondary focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand";

function ChevronDown() {
  return (
    <svg
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m3 5 4 4 4-4" />
    </svg>
  );
}

export function LogoMark({ className = "h-[52px] w-[52px]" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 52 52" className={className}>
      <path d="M26 2a22 22 0 0 0-18.6 32.5L4 48l13.7-3A22 22 0 1 0 26 2Z" fill="#ff6a1f" />
      <circle cx="16" cy="23" r="3" fill="#fff" />
      <circle cx="26" cy="23" r="3" fill="#fff" />
      <circle cx="36" cy="23" r="3" fill="#fff" />
    </svg>
  );
}

export default function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const router = useRouter();
  const { data: session } = useSession();
  const user = session?.user;

  async function onSignOut() {
    setMenuOpen(false);
    await signOut();
    router.refresh();
    router.push("/");
  }

  return (
    <header className="relative z-30 mx-auto w-full max-w-[1440px] px-4 pt-6 sm:px-6 lg:px-16">
      <div className="flex items-center justify-between gap-4">
        <a
          href="#top"
          aria-label="Review It home"
          className="inline-flex min-h-11 shrink-0 items-center gap-3 rounded-full focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <LogoMark className="h-10 w-10 sm:h-[52px] sm:w-[52px]" />
          <span className="font-sans text-[24px] font-bold leading-8 text-ink sm:text-[32px] sm:leading-10">
            Review It
          </span>
        </a>

        <nav aria-label="Primary" className="hidden items-center gap-8 lg:flex xl:gap-12">
          <a href="#how-it-works" className={navLinkClass}>
            Product
            <ChevronDown />
          </a>
          <a href="#how-it-works" className={navLinkClass}>
            How it works
          </a>
          <a href="#how-it-works" className={navLinkClass}>
            Pricing
          </a>
          <a href="#how-it-works" className={navLinkClass}>
            Resources
            <ChevronDown />
          </a>
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {user ? (
            <>
              <span className="hidden max-w-40 truncate text-[17px] font-bold leading-6 text-ink md:inline">
                {user.name}
              </span>
              <a
                href="/links"
                className="inline-flex min-h-11 items-center rounded-full bg-surface px-6 text-[17px] font-bold leading-6 text-ink shadow-sm transition-colors hover:bg-warm focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                My links
              </a>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-brand-amber px-4 text-[15px] font-bold leading-6 text-ink transition-colors hover:bg-brand focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-6 sm:text-[17px]"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <a
                href="/sign-in"
                className="hidden min-h-11 items-center rounded-full bg-surface px-6 text-[17px] font-bold leading-6 text-ink shadow-sm transition-colors hover:bg-warm focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand sm:inline-flex"
              >
                Sign In
              </a>
              <a
                href="/sign-up"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-amber px-4 text-[15px] font-bold leading-6 text-ink transition-colors hover:bg-brand focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-6 sm:text-[17px]"
              >
                Start Free
                <span aria-hidden="true">→</span>
              </a>
            </>
          )}
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="primary-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-surface text-ink shadow-sm focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand lg:hidden"
          >
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 22 22"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            >
              {menuOpen ? (
                <>
                  <path d="m5 5 12 12" />
                  <path d="M17 5 5 17" />
                </>
              ) : (
                <>
                  <path d="M3 6h16" />
                  <path d="M3 11h16" />
                  <path d="M3 16h16" />
                </>
              )}
            </svg>
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          id="primary-menu"
          aria-label="Primary"
          className="mt-3 rounded-3xl bg-surface p-3 shadow-card lg:hidden"
        >
          <a
            href="#how-it-works"
            onClick={() => setMenuOpen(false)}
            className="flex min-h-11 items-center rounded-2xl px-4 text-[17px] font-medium text-ink hover:bg-warm focus-visible:outline-[3px] focus-visible:outline-brand"
          >
            Product
          </a>
          <a
            href="#how-it-works"
            onClick={() => setMenuOpen(false)}
            className="flex min-h-11 items-center rounded-2xl px-4 text-[17px] font-medium text-ink hover:bg-warm focus-visible:outline-[3px] focus-visible:outline-brand"
          >
            How it works
          </a>
          <a
            href="#how-it-works"
            onClick={() => setMenuOpen(false)}
            className="flex min-h-11 items-center rounded-2xl px-4 text-[17px] font-medium text-ink hover:bg-warm focus-visible:outline-[3px] focus-visible:outline-brand"
          >
            Pricing
          </a>
          <a
            href="#how-it-works"
            onClick={() => setMenuOpen(false)}
            className="flex min-h-11 items-center rounded-2xl px-4 text-[17px] font-medium text-ink hover:bg-warm focus-visible:outline-[3px] focus-visible:outline-brand"
          >
            Resources
          </a>
          {user ? (
            <>
              <a
                href="/links"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-11 items-center rounded-2xl px-4 text-[17px] font-medium text-ink hover:bg-warm focus-visible:outline-[3px] focus-visible:outline-brand"
              >
                My links
              </a>
              <button
                type="button"
                onClick={onSignOut}
                className="mt-2 flex min-h-11 w-full cursor-pointer items-center rounded-2xl bg-warm px-4 text-left text-[17px] font-bold text-ink hover:bg-peach-soft focus-visible:outline-[3px] focus-visible:outline-brand sm:hidden"
              >
                Sign out
              </button>
              <p className="px-4 py-2 text-[17px] font-bold text-ink sm:hidden">{user.name}</p>
            </>
          ) : (
            <a
              href="/sign-in"
              onClick={() => setMenuOpen(false)}
              className="mt-2 flex min-h-11 items-center rounded-2xl bg-warm px-4 text-[17px] font-bold text-ink hover:bg-peach-soft focus-visible:outline-[3px] focus-visible:outline-brand sm:hidden"
            >
              Sign In
            </a>
          )}
        </nav>
      ) : null}
    </header>
  );
}
