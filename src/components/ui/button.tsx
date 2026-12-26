import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "destructive" | "icon";

type SharedProps = {
  children: ReactNode;
  loading?: boolean;
  loadingLabel?: ReactNode;
  className?: string;
};

export type ButtonProps =
  | (Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> &
      SharedProps & {
        variant?: Exclude<ButtonVariant, "icon">;
      })
  | (Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> &
      SharedProps & {
        variant: "icon";
        "aria-label": string;
      });

const baseClass =
  "inline-flex items-center justify-center gap-fig-xs font-sans font-bold transition-colors motion-reduce:transition-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:bg-disabled-fill disabled:text-ink-muted";

const variantClass: Record<ButtonVariant, string> = {
  primary:
    "h-14.5 rounded-full bg-brand px-fig-xl text-label-strong text-ink hover:bg-brand-hover active:bg-brand-pressed active:text-inverse",
  secondary:
    "h-13.5 rounded-full border border-border-lilac bg-surface px-fig-xl text-label-strong text-ink hover:bg-warm",
  tertiary: "h-11 rounded-md bg-transparent px-fig-md text-body-small text-ink hover:bg-warm",
  destructive:
    "h-13 rounded-full bg-error px-fig-xl text-label-strong text-inverse hover:bg-error-hover active:bg-error-pressed",
  icon: "h-12 w-12 shrink-0 rounded-full bg-brand p-0 text-ink hover:bg-brand-hover active:bg-brand-pressed active:text-inverse",
};

export function Button(props: ButtonProps) {
  const {
    variant = "primary",
    loading = false,
    loadingLabel,
    className,
    disabled,
    onClick,
    tabIndex,
    "aria-disabled": ariaDisabled,
    children,
    ...rest
  } = props as ButtonProps & { disabled?: boolean };
  const classes = [
    baseClass,
    variantClass[variant],
    loading ? "cursor-wait" : "cursor-pointer",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      {...rest}
      type={props.type ?? "button"}
      onClick={(event) => {
        if (loading) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        onClick?.(event);
      }}
      tabIndex={loading ? -1 : tabIndex}
      aria-disabled={loading ? true : ariaDisabled}
      className={classes}
      disabled={disabled}
      aria-busy={loading || undefined}
    >
      {loading && loadingLabel !== undefined ? loadingLabel : children}
    </button>
  );
}
