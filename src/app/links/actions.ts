"use server";

import {
  confirmImageLinkForUser,
  createWebLinkForUser,
  listLinksForUser,
  type CreateLinkResult,
  type LinkListItem,
} from "@/lib/links";
import { getSessionUser, signInRedirectFor } from "@/lib/session";
import { redirect } from "next/navigation";

export async function createWebLink(input: unknown): Promise<CreateLinkResult> {
  const user = await getSessionUser();
  if (!user) {
    redirect(signInRedirectFor("/links/new"));
  }
  return createWebLinkForUser(user.id, input);
}

export async function confirmImageLink(input: unknown): Promise<CreateLinkResult> {
  const user = await getSessionUser();
  if (!user) {
    redirect(signInRedirectFor("/links/new"));
  }
  return confirmImageLinkForUser(user.id, input);
}

export async function listMyLinks(
  cursor?: string,
): Promise<{ items: LinkListItem[]; nextCursor?: string }> {
  const user = await getSessionUser();
  if (!user) {
    redirect(signInRedirectFor("/links"));
  }
  return listLinksForUser(user.id, cursor);
}
