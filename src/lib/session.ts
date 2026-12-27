import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { validateReturnTarget } from "./auth-shared";
import { auth } from "./auth";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
};

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  if (!session?.user) {
    return null;
  }
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
  };
}

export function signInRedirectFor(intendedPath: string): string {
  const target = validateReturnTarget(intendedPath);
  const params = new URLSearchParams({
    redirectTo: target,
    reason: "session-ended",
  });
  return `/sign-in?${params.toString()}`;
}

export async function requireSessionUser(intendedPath: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect(signInRedirectFor(intendedPath));
  }
  return user;
}
