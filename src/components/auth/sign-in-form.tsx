"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import { signIn } from "@/lib/auth-client";
import { normalizeEmail, validateReturnTarget } from "@/lib/auth-shared";

export function SignInForm({
  redirectTo,
  sessionEnded = false,
}: {
  redirectTo: string;
  sessionEnded?: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = normalizeEmail(email);
    let hasError = false;
    if (!normalizedEmail) {
      setEmailError("Enter your email address.");
      hasError = true;
    } else {
      setEmailError(undefined);
    }
    if (!password) {
      setPasswordError("Enter your password.");
      hasError = true;
    } else {
      setPasswordError(undefined);
    }
    if (hasError) {
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await signIn.email({
        email: normalizedEmail,
        password,
      });
      if (error) {
        setPasswordError("That email or password is not correct.");
        return;
      }
      router.push(validateReturnTarget(redirectTo));
      router.refresh();
    } catch {
      setPasswordError("That email or password is not correct.");
    } finally {
      setSubmitting(false);
    }
  }

  const signUpParams = new URLSearchParams({ redirectTo: validateReturnTarget(redirectTo) });

  return (
    <div>
      <h1 className="text-heading-1 font-bold text-ink">Welcome back</h1>
      <p className="mt-3 text-body-default font-medium text-ink-soft">
        Sign in to see your links and pick up right where you left off.
      </p>

      {sessionEnded ? (
        <p
          role="status"
          className="mt-6 rounded-lg bg-peach-card px-4 py-3 text-body-small font-bold text-ink"
        >
          Your session has ended. Sign in again to continue.
        </p>
      ) : null}

      <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-5">
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={emailError}
          variant="comment"
          disabled={submitting}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={passwordError}
          hint="8 to 128 characters."
          variant="comment"
          disabled={submitting}
        />
        <Button type="submit" loading={submitting} loadingLabel="Signing in" className="w-full">
          Sign in
        </Button>
      </form>

      <p className="mt-6 text-body-small font-medium text-ink-soft">
        New to Review It?{" "}
        <Link
          href={`/sign-up?${signUpParams.toString()}`}
          className="font-bold text-ink underline decoration-brand decoration-2 underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
