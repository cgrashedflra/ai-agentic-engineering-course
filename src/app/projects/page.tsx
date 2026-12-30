import type { Metadata } from "next";
import Link from "next/link";
import { AppHeader } from "@/components/app/app-header";
import { listProjectsForUser } from "@/lib/projects";
import { requireSessionUser } from "@/lib/session";
import { EmptyStateCreate } from "./empty-state";

export const instant = false;

export const metadata: Metadata = {
  title: "Your projects · Review It",
  description: "See the projects you created, newest first.",
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
  }).format(date);
}

export default async function ProjectsPage() {
  const user = await requireSessionUser("/projects");
  const { items } = await listProjectsForUser(user.id);

  return (
    <div className="min-h-full flex-1 bg-canvas font-sans text-ink">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-heading-1 font-bold text-ink">My projects</h1>
            <p className="mt-2 text-body-default font-medium text-ink-soft">
              Newest first. Open a project to see its preview, or open a draft to finish it. Only a
              hash of the public link is stored, and the preview address itself carries the link, so
              Share Link on the public preview copies it whenever you open it.
            </p>
          </div>
          <Link
            href="/projects/new"
            className="inline-flex h-13.5 items-center rounded-full bg-brand px-fig-xl text-label-strong text-ink transition-colors hover:bg-brand-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Create project
          </Link>
        </div>

        <div className="mt-10">
          {items.length === 0 ? (
            <EmptyStateCreate />
          ) : (
            <>
              <ul className="flex flex-col gap-4">
                {items.map((item) => {
                  const href =
                    item.status === "DRAFT"
                      ? `/projects/${item.id}/finish`
                      : `/projects/${item.id}`;
                  return (
                    <li
                      key={item.id}
                      className="relative rounded-lg border border-border-soft bg-surface p-6 shadow-card transition-colors hover:border-border-lilac"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <h2 className="min-w-0 text-heading-4 font-bold text-ink">
                          <Link
                            href={href}
                            className="rounded-sm after:absolute after:inset-0 after:rounded-lg focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                          >
                            {item.title}
                          </Link>
                        </h2>
                        <span className="inline-flex shrink-0 flex-wrap items-center gap-2">
                          <span
                            className={
                              "inline-flex items-center gap-2 rounded-full px-3 py-1 text-body-small font-bold text-ink " +
                              (item.surface === "LIVE" ? "bg-peach-card" : "bg-lilac")
                            }
                          >
                            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-ink" />
                            {item.surface === "LIVE" ? "Live preview" : "Image"}
                          </span>
                          {item.status === "DRAFT" ? (
                            <span className="inline-flex items-center gap-2 rounded-full bg-warm px-3 py-1 text-body-small font-bold text-ink-soft ring-1 ring-border-lilac">
                              <span
                                aria-hidden="true"
                                className="h-2 w-2 rounded-full bg-current"
                              />
                              Draft
                            </span>
                          ) : null}
                        </span>
                      </div>
                      <p className="mt-2 break-all text-body-small font-medium text-ink-soft">
                        {item.targetLabel}
                      </p>
                      <p className="mt-3 text-caption font-medium text-ink-muted">
                        Created <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
                      </p>
                    </li>
                  );
                })}
              </ul>
              {items.length >= 100 ? (
                <p className="mt-6 text-body-small font-medium text-ink-muted">
                  Showing your newest 100 projects.
                </p>
              ) : null}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
