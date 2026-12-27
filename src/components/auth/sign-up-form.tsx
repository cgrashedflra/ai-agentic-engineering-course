"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import { signUp } from "@/lib/auth-client";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  deriveSharerName,
  normalizeEmail,
  validateReturnTarget,
} from "@/lib/auth-shared";

export function SignUpForm({ redirectTo }: { redirectTo: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [duplicateEmail, setDuplicateEmail] = useState(false);
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = normalizeEmail(email);
    let hasError = false;
    setDuplicateEmail(false);
    setFormError(undefined);

    if (!normalizedEmail.includes("@")) {
      setEmailError("Enter a valid email address.");
      hasError = true;
    } else {
      setEmailError(undefined);
    }
    if (password.length < PASSWORD_MIN_LENGTH) {
      setPasswordError("Use at least 8 characters.");
      hasError = true;
    } else if (password.length > PASSWORD_MAX_LENGTH) {
      setPasswordError("Use at most 128 characters.");
      hasError = true;
    } else {
      setPasswordError(undefined);
    }
    if (hasError) {
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await signUp.email({
        email: normalizedEmail,
        password,
        name: deriveSharerName(normalizedEmail),
      });
      if (error) {
        const code = `${error.code ?? ""}`.toUpperCase();
        const message = `${error.message ?? ""}`.toLowerCase();
        if (
          code.includes("ALREADY") ||
          code.includes("EXIST") ||
          message.includes("already") ||
          message.includes("duplicate")
        ) {
          setEmailError("An account with that email already exists.");
          setDuplicateEmail(true);
        } else if (code.includes("PASSWORD")) {
          setPasswordError("Use a password of at least 8 and at most 128 characters.");
        } else {
          setFormError("We could not create your account. Try again in a moment.");
        }
        return;
      }
      router.push(validateReturnTarget(redirectTo));
      router.refresh();
    } catch {
      setFormError("We could not create your account. Try again in a moment.");
    } finally {
      setSubmitting(false);
    }
  }

  const signInParams = new URLSearchParams({ redirectTo: validateReturnTarget(redirectTo) });

  return (
    <div>
      <h1 className="text-heading-1 font-bold text-ink">Create your account</h1>
      <p className="mt-3 text-body-default font-medium text-ink-soft">
        Your links belong to your email and password. No name to invent, we take it from your email.
      </p>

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
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={passwordError}
          hint="8 to 128 characters."
          variant="comment"
          disabled={submitting}
        />
        {duplicateEmail ? (
          <p role="alert" className="text-body-small font-bold text-error">
            An account with that email already exists.{" "}
            <Link
              href={`/sign-in?${signInParams.toString()}`}
              className="text-ink underline decoration-brand decoration-2 underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Sign in instead
            </Link>
          </p>
        ) : null}
        {formError ? (
          <p role="alert" className="text-body-small font-bold text-error">
            {formError}
          </p>
        ) : null}
        <Button
          type="submit"
          loading={submitting}
          loadingLabel="Creating account"
          className="w-full"
        >
          Create account
        </Button>
      </form>

      <p className="mt-6 text-body-small font-medium text-ink-soft">
        Already have an account?{" "}
        <Link
          href={`/sign-in?${signInParams.toString()}`}
          className="font-bold text-ink underline decoration-brand decoration-2 underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
