import Image from "next/image";

export type AvatarSize = "sm" | "md" | "lg";
export type AvatarTone = "lavender" | "peach" | "mint" | "sky" | "butter";

export type AvatarProps = {
  name: string;
  src?: string;
  size?: AvatarSize;
  tone?: AvatarTone;
  decorative?: boolean;
  className?: string;
};

const sizeClass: Record<AvatarSize, string> = {
  sm: "h-9.5 w-9.5 text-caption",
  md: "h-11 w-11 text-sm",
  lg: "h-13 w-13 text-body-small",
};

const imageSize: Record<AvatarSize, string> = {
  sm: "38px",
  md: "44px",
  lg: "52px",
};

const toneClass: Record<AvatarTone, string> = {
  lavender: "bg-lilac",
  peach: "bg-peach-card",
  mint: "bg-mint",
  sky: "bg-sky",
  butter: "bg-butter-card",
};

export function avatarInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

export function Avatar({
  name,
  src,
  size = "md",
  tone = "lavender",
  decorative = false,
  className,
}: AvatarProps) {
  const classes = [
    "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-sans font-bold text-ink",
    sizeClass[size],
    toneClass[tone],
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  if (src) {
    return (
      <span className={classes} aria-hidden={decorative || undefined}>
        <Image
          src={src}
          alt={decorative ? "" : name}
          fill
          sizes={imageSize[size]}
          className="object-cover"
        />
      </span>
    );
  }

  const initials = avatarInitials(name);
  return (
    <span
      className={classes}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative || undefined}
    >
      <span aria-hidden="true">{initials}</span>
    </span>
  );
}
