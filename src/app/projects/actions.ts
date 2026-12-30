"use server";

import {
  deleteDraftProjectForUser,
  getShareablePublicUrlForOwner,
  listProjectsForUser,
  publishImageProjectForUser,
  publishLiveProjectForUser,
  saveImageDraftForUser,
  saveLiveDraftForUser,
  type ProjectListItem,
  type ProjectResult,
} from "@/lib/projects";
import { getSessionUser, signInRedirectFor } from "@/lib/session";
import { redirect } from "next/navigation";

export async function publishLiveProject(input: unknown): Promise<ProjectResult> {
  const user = await getSessionUser();
  if (!user) {
    redirect(signInRedirectFor("/projects/new"));
  }
  return publishLiveProjectForUser(user.id, input);
}

export async function saveLiveDraft(input: unknown): Promise<ProjectResult> {
  const user = await getSessionUser();
  if (!user) {
    redirect(signInRedirectFor("/projects/new"));
  }
  return saveLiveDraftForUser(user.id, input);
}

export async function publishImageProject(input: unknown): Promise<ProjectResult> {
  const user = await getSessionUser();
  if (!user) {
    redirect(signInRedirectFor("/projects/new"));
  }
  return publishImageProjectForUser(user.id, input);
}

export async function saveImageDraft(input: unknown): Promise<ProjectResult> {
  const user = await getSessionUser();
  if (!user) {
    redirect(signInRedirectFor("/projects/new"));
  }
  return saveImageDraftForUser(user.id, input);
}

export async function deleteDraftProject(input: unknown): Promise<boolean> {
  const user = await getSessionUser();
  if (!user) {
    redirect(signInRedirectFor("/projects/new"));
  }
  if (typeof input !== "string" || input.trim().length === 0) {
    return false;
  }
  return deleteDraftProjectForUser(user.id, input);
}

// Owner-only share link retrieval. The session check runs first and the owner id for the
// lookup comes from the session, never from the client. The decrypted token never leaves
// this server-to-owner response beyond the built public URL itself.
export async function getProjectShareLink(projectId: string) {
  const user = await getSessionUser();
  if (!user) {
    redirect(signInRedirectFor("/projects"));
  }
  if (typeof projectId !== "string" || projectId.trim().length === 0) {
    return { kind: "notFound" } as const;
  }
  return getShareablePublicUrlForOwner(user.id, projectId);
}

export async function listMyProjects(
  cursor?: string,
): Promise<{ items: ProjectListItem[]; nextCursor?: string }> {
  const user = await getSessionUser();
  if (!user) {
    redirect(signInRedirectFor("/projects"));
  }
  return listProjectsForUser(user.id, cursor);
}
