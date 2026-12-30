import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { framingReasonSentence } from "@/lib/framing-check";
import { prisma } from "@/lib/prisma";
import { readPreviewByToken } from "@/lib/preview";
import { getSessionUser } from "@/lib/session";
import { createReadUrl } from "@/lib/storage";
import { PreviewWorkspace } from "./preview-workspace";

export const instant = false;

const getPreview = cache(readPreviewByToken);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const preview = await getPreview(token);
  if (!preview) {
    return { title: "Project not found · Review It" };
  }
  return {
    title: `${preview.title} · Review It`,
    robots: { index: false, follow: false },
  };
}

function viewerImageSrc(value: string | null | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  if (value.startsWith("/") || value.startsWith("https://") || value.startsWith("data:image/")) {
    return value;
  }
  return undefined;
}

export default async function PreviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const preview = await getPreview(token);
  if (!preview) {
    notFound();
  }

  const sessionUser = await getSessionUser();
  let viewerImageSrcValue: string | undefined;
  if (sessionUser) {
    const viewerRow = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: { image: true },
    });
    viewerImageSrcValue = viewerImageSrc(viewerRow?.image);
  }

  const surfaceKey = preview.mode === "image" ? preview.imageStorageKey : undefined;
  let surfaceImageUrl: string | undefined;
  if (surfaceKey) {
    try {
      surfaceImageUrl = (await createReadUrl(surfaceKey)) ?? undefined;
    } catch {
      surfaceImageUrl = undefined;
    }
  }

  const browserLabel = preview.targetUrl ?? preview.imageFileName ?? preview.title;

  return (
    <PreviewWorkspace
      title={preview.title}
      description={preview.description}
      mode={preview.mode}
      targetUrl={preview.targetUrl}
      imageFileName={preview.imageFileName}
      surfaceImageUrl={surfaceImageUrl}
      thumbnailUrl={surfaceImageUrl}
      browserLabel={browserLabel}
      {...(preview.framingReason
        ? { framingReasonSentence: framingReasonSentence(preview.framingReason) }
        : {})}
      owner={preview.owner}
      people={preview.people}
      threads={preview.threads}
      viewer={{
        loggedIn: Boolean(sessionUser),
        ...(sessionUser ? { name: sessionUser.name } : {}),
        ...(viewerImageSrcValue ? { imageSrc: viewerImageSrcValue } : {}),
      }}
    />
  );
}
