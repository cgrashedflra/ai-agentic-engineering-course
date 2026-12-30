import { useId, useRef, type InputHTMLAttributes } from "react";
import { ArrowUpIcon, CloseIcon, LinkIcon } from "./icons";

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  id?: string;
  label: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  variant?: "url" | "comment";
  onSend?: () => void;
  sendLabel?: string;
  onClear?: () => void;
  clearLabel?: string;
};

export function Input({
  id,
  label,
  hideLabel = false,
  hint,
  error,
  variant = "url",
  onSend,
  sendLabel = "Send comment",
  onClear,
  clearLabel,
  className,
  disabled,
  placeholder,
  value,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  ...rest
}: InputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const generatedId = useId();
  const hintId = useId();
  const errorId = useId();
  const inputId = id ?? generatedId;
  const describedBy =
    [hint ? hintId : undefined, error ? errorId : undefined, ariaDescribedBy]
      .filter(Boolean)
      .join(" ") || undefined;

  const containerClass = [
    "flex items-center bg-surface transition-colors motion-reduce:transition-none focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink",
    variant === "url"
      ? "h-15.5 gap-fig-sm rounded-full px-6 shadow-card"
      : "h-13 gap-fig-xs rounded-full pl-5 pr-2.5",
    error
      ? "border-2 border-error"
      : variant === "url"
        ? "border-2 border-transparent"
        : "border-2 border-border-lilac",
    disabled ? "bg-warm" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const outerClass = ["w-full", className ?? ""].filter(Boolean).join(" ");

  return (
    <div className={outerClass}>
      <label
        htmlFor={inputId}
        className={hideLabel ? "sr-only" : "mb-fig-xs block text-label-strong text-ink"}
      >
        {label}
      </label>
      <div className={containerClass}>
        {variant === "url" ? (
          <span aria-hidden="true" className="flex shrink-0 text-ink-soft">
            <LinkIcon size={24} />
          </span>
        ) : null}
        <input
          {...rest}
          ref={inputRef}
          id={inputId}
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          aria-invalid={error ? true : ariaInvalid}
          aria-describedby={describedBy}
          className={
            "min-w-0 flex-1 bg-transparent font-medium text-ink outline-none placeholder:text-ink-muted " +
            (variant === "url" ? "text-body-default" : "text-body-small")
          }
        />
        {onClear && typeof value === "string" && value.length > 0 ? (
          <button
            type="button"
            aria-label={clearLabel ?? `Clear ${label}`}
            disabled={disabled}
            onClick={() => {
              onClear();
              inputRef.current?.focus();
            }}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:text-ink-muted"
          >
            <CloseIcon size={18} />
          </button>
        ) : null}
        {variant === "comment" && onSend ? (
          <button
            type="button"
            aria-label={sendLabel}
            disabled={disabled}
            onClick={onSend}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed"
          >
            <span
              aria-hidden="true"
              className={
                "flex h-9 w-9 items-center justify-center rounded-full " +
                (disabled ? "bg-disabled-fill text-ink-muted" : "bg-brand text-ink")
              }
            >
              <ArrowUpIcon size={18} />
            </span>
          </button>
        ) : null}
      </div>
      {hint ? (
        <p id={hintId} className="mt-fig-xs text-caption text-ink-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="mt-fig-xs text-caption font-medium text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
