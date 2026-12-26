export type BadgeStatus = "open" | "in-review" | "resolved";

export type BadgeProps = {
  status: BadgeStatus;
  count?: number;
  className?: string;
};

const labelByStatus: Record<BadgeStatus, string> = {
  open: "Open",
  "in-review": "In Review",
  resolved: "Resolved",
};

const classByStatus: Record<BadgeStatus, string> = {
  open: "bg-status-open-bg text-status-open-text",
  "in-review": "bg-status-review-bg text-status-review-text",
  resolved: "bg-status-resolved-bg text-status-resolved-text",
};

export function Badge({ status, count, className }: BadgeProps) {
  const label = labelByStatus[status];
  const classes = [
    "inline-flex h-10 items-center gap-fig-xs rounded-full px-fig-md font-sans text-sm font-bold",
    classByStatus[status],
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={classes} aria-label={count === undefined ? label : `${label}, ${count}`}>
      <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-current" />
      <span aria-hidden="true">{label}</span>
      {count === undefined ? null : <span aria-hidden="true">{count}</span>}
    </span>
  );
}
