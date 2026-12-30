import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app/app-header";
import { loadDraftProjectForUser } from "@/lib/projects";
import { requireSessionUser } from "@/lib/session";
import { createReadUrl } from "@/lib/storage";
import { NewProjectForm } from "../../new/new-project-form";

export const instant = false;

export const metadata: Metadata = {
  title: "Finish project · Review It",
  description: "Finish a draft project and publish it.",
};

export default async function FinishProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireSessionUser(`/projects/${id}/finish`);
  const draft = await loadDraftProjectForUser(user.id, id);
  if (!draft) {
    notFound();
  }

  let attachedThumbnailUrl: string | undefined;
  if (draft.image) {
    try {
      attachedThumbnailUrl = (await createReadUrl(draft.image.storageKey)) ?? undefined;
    } catch {
      attachedThumbnailUrl = undefined;
    }
  }

  return (
    <div className="min-h-full flex-1 bg-canvas font-sans text-ink">
      <AppHeader />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-10 sm:px-6">
        <NewProjectForm
          initialDraft={{
            ...draft,
            ...(attachedThumbnailUrl ? { attachedThumbnailUrl } : {}),
          }}
        />
      </main>
    </div>
  );
}
