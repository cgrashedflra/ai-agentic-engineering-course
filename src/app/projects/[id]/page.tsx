import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getProjectShareLink } from "@/app/projects/actions";
import { PreviewWorkspace } from "@/app/r/[token]/preview-workspace";
import { framingReasonSentence } from "@/lib/framing-check";
import { resolveOwnerPreview } from "@/lib/preview";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/session";
import { createReadUrl } from "@/lib/storage";

export const instant = false;

export const metadata: Metadata = {
  title: "Project · Review It",
  robots: { index: false, follow: false },
};

function viewerImageSrc(value: string | null | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  if (value.startsWith("/") || value.startsWith("https://") || value.startsWith("data:image/")) {
    return value;
  }
  return undefined;
}

export default async function OwnerProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireSessionUser(`/projects/${id}`);
  const resolution = await resolveOwnerPreview(user.id, id);
  if (resolution.kind === "notFound") {
    notFound();
  }
  if (resolution.kind === "draft") {
    redirect(`/projects/${id}/finish`);
  }

  const preview = resolution.data;
  const viewerRow = await prisma.user.findUnique({
    where: { id: user.id },
    select: { image: true },
  });
  const viewerImage = viewerImageSrc(viewerRow?.image);

  let surfaceImageUrl: string | undefined;
  if (preview.mode === "image" && preview.imageStorageKey) {
    try {
      surfaceImageUrl = (await createReadUrl(preview.imageStorageKey)) ?? undefined;
    } catch {
      surfaceImageUrl = undefined;
    }
  }

  return (
    <PreviewWorkspace
      title={preview.title}
      description={preview.description}
      mode={preview.mode}
      targetUrl={preview.targetUrl}
      imageFileName={preview.imageFileName}
      surfaceImageUrl={surfaceImageUrl}
      thumbnailUrl={surfaceImageUrl}
      browserLabel={preview.targetUrl ?? preview.imageFileName ?? preview.title}
      {...(preview.framingReason
        ? { framingReasonSentence: framingReasonSentence(preview.framingReason) }
        : {})}
      shareLinkAction={getProjectShareLink.bind(null, id)}
      owner={preview.owner}
      people={preview.people}
      threads={preview.threads}
      viewer={{
        loggedIn: true,
        name: user.name,
        ...(viewerImage ? { imageSrc: viewerImage } : {}),
      }}
    />
  );
}
