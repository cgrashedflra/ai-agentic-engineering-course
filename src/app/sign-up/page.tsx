import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { validateReturnTarget } from "@/lib/auth-shared";

export const instant = false;

export const metadata: Metadata = {
  title: "Create account · Review It",
  description: "Create a Review It account with your email and a password.",
};

function firstParam(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SignUpPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const redirectTo = validateReturnTarget(firstParam(params.redirectTo));

  return (
    <AuthShell>
      <SignUpForm redirectTo={redirectTo} />
    </AuthShell>
  );
}
