"use client";

import { useId, useState, type FormEvent } from "react";

type FormState =
  { kind: "idle" } | { kind: "error"; message: string } | { kind: "ready"; link: string };

function toReviewLink(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export default function LinkReviewForm() {
  const inputId = useId();
  const messageId = useId();
  const [link, setLink] = useState("");
  const [state, setState] = useState<FormState>({ kind: "idle" });

  const describedBy = state.kind === "error" ? messageId : undefined;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!link.trim()) {
      setState({
        kind: "error",
        message: "Paste a link first, then choose Start Review.",
      });
      return;
    }
    const reviewLink = toReviewLink(link);
    if (!reviewLink) {
      setState({
        kind: "error",
        message: "That does not look like a link. Try your project address again.",
      });
      return;
    }
    setState({ kind: "ready", link: reviewLink });
  }

  return (
    <div className="w-full max-w-[650px]">
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex flex-col gap-2 rounded-[28px] bg-surface p-2 shadow-card transition-shadow focus-within:ring-[3px] focus-within:ring-brand focus-within:ring-offset-2 focus-within:ring-offset-canvas sm:flex-row sm:items-center sm:gap-1 sm:rounded-full sm:py-1 sm:pl-6 sm:pr-1"
      >
        <label htmlFor={inputId} className="sr-only">
          Paste your website or review link
        </label>
        <span aria-hidden="true" className="hidden shrink-0 text-ink-soft sm:block">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M11.5 16.5 17 11" />
            <path d="M14.8 8.2 16.9 6.1a3.9 3.9 0 0 1 5.5 5.5l-2.1 2.1" />
            <path d="M13.2 19.8 11.1 21.9a3.9 3.9 0 0 1-5.5-5.5l2.1-2.1" />
          </svg>
        </span>
        <input
          id={inputId}
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="Paste your website or review link..."
          value={link}
          onChange={(event) => {
            setLink(event.target.value);
            if (state.kind !== "idle") setState({ kind: "idle" });
          }}
          aria-invalid={state.kind === "error"}
          aria-describedby={describedBy}
          className="h-[52px] w-full min-w-0 flex-1 bg-transparent px-4 text-[17px] font-medium leading-6 text-ink outline-none placeholder:text-ink-muted sm:px-3"
        />
        <button
          type="submit"
          className="inline-flex h-[52px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-brand px-8 text-[17px] font-bold leading-6 text-white transition-colors hover:bg-brand-hover focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-brand active:bg-brand-hover sm:h-[54px]"
        >
          Start Review
          <span aria-hidden="true">→</span>
        </button>
      </form>

      {state.kind === "error" ? (
        <p
          id={messageId}
          role="alert"
          className="mt-3 text-center text-sm font-bold leading-5 text-error sm:text-left sm:pl-6"
        >
          {state.message}
        </p>
      ) : null}

      {state.kind === "ready" ? (
        <p
          role="status"
          className="mt-3 text-center text-sm font-bold leading-5 text-ink sm:text-left sm:pl-6"
        >
          <span className="text-resolved">Ready when you are.</span>{" "}
          <span className="break-all font-medium text-ink-soft">{state.link}</span>
        </p>
      ) : null}
    </div>
  );
}
