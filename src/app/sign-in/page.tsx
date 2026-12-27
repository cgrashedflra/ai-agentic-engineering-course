import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/sign-in-form";
import { validateReturnTarget } from "@/lib/auth-shared";

export const instant = false;

export const metadata: Metadata = {
  title: "Sign in · Review It",
  description: "Sign in to Review It to see your share links.",
};

function firstParam(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SignInPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const redirectTo = validateReturnTarget(firstParam(params.redirectTo));
  const sessionEnded = firstParam(params.reason) === "session-ended";

  return (
    <AuthShell>
      <SignInForm redirectTo={redirectTo} sessionEnded={sessionEnded} />
    </AuthShell>
  );
}
