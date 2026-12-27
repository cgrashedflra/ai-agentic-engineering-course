import type { Metadata } from "next";
import Link from "next/link";
import { AppHeader } from "@/components/app/app-header";
import { listLinksForUser } from "@/lib/links";
import { requireSessionUser } from "@/lib/session";
import { EmptyStateCreate } from "./empty-state";

export const instant = false;

export const metadata: Metadata = {
  title: "Your links · Review It",
  description: "See the share links you created, newest first.",
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
  }).format(date);
}

export default async function LinksPage() {
  const user = await requireSessionUser("/links");
  const { items } = await listLinksForUser(user.id);

  return (
    <div className="min-h-full flex-1 bg-canvas font-sans text-ink">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-heading-1 font-bold text-ink">Your links</h1>
            <p className="mt-2 text-body-default font-medium text-ink-soft">
              Newest first. Public links are shown once when you create them, so keep your copies
              somewhere safe.
            </p>
          </div>
          <Link
            href="/links/new"
            className="inline-flex h-13.5 items-center rounded-full bg-brand px-fig-xl text-label-strong text-ink transition-colors hover:bg-brand-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Create link
          </Link>
        </div>

        <div className="mt-10">
          {items.length === 0 ? (
            <EmptyStateCreate />
          ) : (
            <>
              <ul className="flex flex-col gap-4">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-lg border border-border-soft bg-surface p-6 shadow-card"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <h2 className="min-w-0 text-heading-4 font-bold text-ink">{item.title}</h2>
                      <span
                        className={
                          "inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-body-small font-bold text-ink " +
                          (item.targetKind === "LIVE_PAGE" ? "bg-peach-card" : "bg-lilac")
                        }
                      >
                        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-ink" />
                        {item.targetKind === "LIVE_PAGE" ? "Live page" : "Image"}
                      </span>
                    </div>
                    <p className="mt-2 break-all text-body-small font-medium text-ink-soft">
                      {item.targetLabel}
                    </p>
                    <p className="mt-3 text-caption font-medium text-ink-muted">
                      Created <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
                    </p>
                  </li>
                ))}
              </ul>
              {items.length >= 100 ? (
                <p className="mt-6 text-body-small font-medium text-ink-muted">
                  Showing your newest 100 links.
                </p>
              ) : null}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
