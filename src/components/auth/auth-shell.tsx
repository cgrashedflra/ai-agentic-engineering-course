import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/landing/site-header";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-full flex-1 bg-canvas font-sans text-ink lg:grid-cols-2">
      <section className="flex flex-col px-4 py-6 sm:px-6 lg:px-16">
        <Link
          href="/"
          aria-label="Review It home"
          className="inline-flex min-h-11 w-fit shrink-0 items-center gap-3 rounded-full focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <LogoMark className="h-10 w-10" />
          <span className="text-heading-3 font-bold text-ink">Review It</span>
        </Link>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </section>

      <section
        aria-hidden="true"
        className="relative overflow-hidden bg-peach-soft px-6 py-12 lg:flex lg:flex-col lg:items-center lg:justify-center lg:px-16"
      >
        <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-lilac" />
        <div className="absolute -bottom-32 -right-16 h-80 w-80 rounded-full bg-mint" />
        <div className="relative mx-auto w-full max-w-xl">
          <p className="w-fit rounded-md bg-surface px-4 py-2 font-hand text-handwritten-accent text-ink shadow-card">
            Happy to see you
          </p>
          <h2 className="mt-6 font-display text-heading-1 text-ink">
            Share. Comment. <span className="font-accent text-brand-secondary">Improve.</span>
          </h2>
          <p className="mt-4 max-w-md text-body-default font-medium text-ink-soft">
            One calm place for your links, so client feedback lands on the work itself and never
            gets lost in messages.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/hero/main-hero-illustration.png"
            alt=""
            className="mt-8 w-full rounded-lg shadow-card"
          />
        </div>
      </section>
    </div>
  );
}
