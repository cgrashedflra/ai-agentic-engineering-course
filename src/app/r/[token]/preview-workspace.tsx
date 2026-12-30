"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LogoMark } from "@/components/landing/site-header";
import {
  ArrowRightIcon,
  Avatar,
  BellIcon,
  Button,
  ChevronDownIcon,
  CopyIcon,
  CropIcon,
  CursorIcon,
  ExpandIcon,
  EyeIcon,
  HeartIcon,
  Input,
  LinkIcon,
  LockIcon,
  MessageIcon,
  MoreIcon,
  PinIcon,
  PlusIcon,
  ReplyIcon,
  TextIcon,
} from "@/components/ui";
import {
  offsetPins,
  pinAccessibleName,
  relativeTimeWords,
  type PersonRow,
  type PreviewMode,
  type PreviewThread,
  type ShareLinkResult,
} from "@/lib/preview-shared";

export type PreviewWorkspaceProps = {
  title: string;
  mode: PreviewMode;
  targetUrl?: string;
  imageFileName?: string;
  surfaceImageUrl?: string;
  thumbnailUrl?: string;
  browserLabel: string;
  framingReasonSentence?: string;
  shareLinkAction?: () => Promise<ShareLinkResult>;
  owner: { name: string; imageSrc?: string };
  people: PersonRow[];
  threads: PreviewThread[];
  viewer: { loggedIn: boolean; name?: string; imageSrc?: string };
};

type MobileTab = "surface" | "comments" | "people";

const TOOLBAR_TOOLS = [
  { label: "Select and pin coming later", Icon: CursorIcon },
  { label: "Draw coming later", Icon: CropIcon },
  { label: "Add text coming later", Icon: TextIcon },
  { label: "Add link coming later", Icon: LinkIcon },
  { label: "Add a comment coming later", Icon: MessageIcon },
];

const AVATAR_TONES = ["lavender", "peach", "mint", "sky", "butter"] as const;

function toneForName(name: string): (typeof AVATAR_TONES)[number] {
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.codePointAt(0)!) % 997;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length] ?? "lavender";
}

function TimeWords({ iso, nowMs }: { iso: string; nowMs: number | null }) {
  if (nowMs === null) {
    return null;
  }
  return <>{relativeTimeWords(iso, nowMs)}</>;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

function PinShape({ muted }: { muted: boolean }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 28"
      className={`h-9 w-8 drop-shadow-card ${muted ? "text-ink-muted" : "text-brand"}`}
      fill="currentColor"
    >
      <path d="M12 1.5C7.3 1.5 3.5 5.2 3.5 9.8c0 5.8 8.5 12.6 8.5 12.6s8.5-6.8 8.5-12.6C20.5 5.2 16.7 1.5 12 1.5Z" />
      <circle cx="12" cy="10" r="3.4" className="fill-surface" />
    </svg>
  );
}

export function PreviewWorkspace(props: PreviewWorkspaceProps) {
  const {
    title,
    mode,
    targetUrl,
    imageFileName,
    surfaceImageUrl,
    thumbnailUrl,
    browserLabel,
    framingReasonSentence,
    shareLinkAction,
    owner,
    people,
    threads,
    viewer,
  } = props;
  const router = useRouter();

  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>("surface");
  const [peopleExpanded, setPeopleExpanded] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [shareRotated, setShareRotated] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  const [addressCopied, setAddressCopied] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const [checking, setChecking] = useState(mode === "checking");
  const [surfaceSize, setSurfaceSize] = useState<{ width: number; height: number } | null>(null);

  const windowRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const pinRefs = useRef(new Map<string, HTMLButtonElement>());
  const threadRefs = useRef(new Map<string, HTMLElement>());
  const selectionSource = useRef<"pin" | "thread" | null>(null);

  useEffect(() => {
    // The reader clock is read once the browser owns the page, so server and first client render agree.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const runCheck = useCallback(async () => {
    setChecking(true);
    setCheckFailed(false);
    try {
      const response = await fetch("check-link", { method: "POST" });
      const body = (await response.json().catch(() => ({}))) as { mode?: string };
      if (body.mode === "embed" || body.mode === "cannotShow" || body.mode === "image") {
        router.refresh();
      } else {
        setCheckFailed(true);
      }
    } catch {
      setCheckFailed(true);
    } finally {
      setChecking(false);
    }
  }, [router]);

  useEffect(() => {
    if (mode === "checking") {
      // Runs once when the legacy checking mode first renders.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void runCheck();
    }
  }, [mode, runCheck]);

  const effectiveMode: PreviewMode | "checkFailed" =
    mode === "checking" && checkFailed ? "checkFailed" : mode;

  const hasSurface = effectiveMode === "embed" || effectiveMode === "image";

  const pins = useMemo(
    () =>
      threads.filter(
        (thread) =>
          thread.pinX !== null &&
          thread.pinX !== undefined &&
          thread.pinY !== null &&
          thread.pinY !== undefined,
      ),
    [threads],
  );
  const pinKey = pins.map((pin) => `${pin.id}:${pin.pinX},${pin.pinY}`).join("|");
  const offsets = useMemo(
    () =>
      offsetPins(
        pins.map((pin) => ({ id: pin.id, x: pin.pinX ?? 0, y: pin.pinY ?? 0 })),
        surfaceSize?.width ?? 0,
        surfaceSize?.height ?? 0,
      ),
    // Recompute when the measured surface changes size.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pinKey, surfaceSize?.width, surfaceSize?.height],
  );

  useEffect(() => {
    const element = surfaceRef.current;
    if (!element) {
      return;
    }
    const update = () =>
      setSurfaceSize({ width: element.clientWidth, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [effectiveMode, mobileTab]);

  useEffect(() => {
    if (!selectedPinId) {
      return;
    }
    if (selectionSource.current === "pin") {
      threadRefs.current.get(selectedPinId)?.scrollIntoView({ block: "nearest" });
    } else if (selectionSource.current === "thread") {
      pinRefs.current.get(selectedPinId)?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedPinId, mobileTab]);

  function selectFromPin(id: string) {
    selectionSource.current = "pin";
    setSelectedPinId((current) => (current === id ? null : id));
  }

  function selectFromThread(id: string) {
    selectionSource.current = "thread";
    setSelectedPinId(id);
    setMobileTab("surface");
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await windowRef.current?.requestFullscreen();
      }
    } catch {
      // Fullscreen can be refused by the browser. The window stays usable inline.
    }
  }

  async function onShare() {
    setShareFailed(false);
    setShareRotated(false);
    let url = window.location.href;
    if (shareLinkAction) {
      const result = await shareLinkAction();
      if (result.kind === "notFound") {
        setShareFailed(true);
        return;
      }
      url = result.publicUrl;
      setShareRotated(result.kind === "rotated");
    }
    if (await copyText(url)) {
      setSharedCopied(true);
    }
  }

  async function onCopyAddress() {
    if (targetUrl && (await copyText(targetUrl))) {
      setAddressCopied(true);
    }
  }

  const selectedThread = threads.find((thread) => thread.id === selectedPinId) ?? null;
  const visiblePeople = peopleExpanded ? people : people.slice(0, 4);
  const hiddenPeopleCount = Math.max(0, people.length - 4);
  const rootCount = threads.length;
  const initial = title.trim().charAt(0).toUpperCase() || "?";

  const pinLayer = (
    <>
      <div className="pointer-events-none absolute inset-0">
        {pins.map((pin) => {
          const offset = offsets[pin.id] ?? { dx: 0, dy: 0 };
          const resolved = pin.status === "RESOLVED";
          const selected = selectedPinId === pin.id;
          return (
            <button
              key={pin.id}
              ref={(element) => {
                if (element) {
                  pinRefs.current.set(pin.id, element);
                } else {
                  pinRefs.current.delete(pin.id);
                }
              }}
              type="button"
              aria-pressed={selected}
              aria-label={pinAccessibleName({
                authorKind: pin.authorKind,
                authorName: pin.authorName,
                replyCount: pin.replies.length,
                status: pin.status,
              })}
              onClick={() => selectFromPin(pin.id)}
              style={{
                left: `calc(${(pin.pinX ?? 0) * 100}% + ${offset.dx}px)`,
                top: `calc(${(pin.pinY ?? 0) * 100}% + ${offset.dy}px)`,
              }}
              className="pointer-events-auto absolute flex h-11 w-11 -translate-x-1/2 -translate-y-[92%] cursor-pointer items-start justify-center rounded-full transition-transform hover:scale-105 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <span className={selected ? "scale-115" : undefined}>
                <PinShape muted={resolved} />
              </span>
            </button>
          );
        })}
      </div>
      {selectedThread &&
      selectedThread.pinX !== null &&
      selectedThread.pinX !== undefined &&
      selectedThread.pinY !== null &&
      selectedThread.pinY !== undefined ? (
        <div
          aria-hidden="true"
          style={{
            left: `calc(${selectedThread.pinX * 100}% + ${offsets[selectedThread.id]?.dx ?? 0}px)`,
            top: `calc(${selectedThread.pinY * 100}% + ${offsets[selectedThread.id]?.dy ?? 0}px)`,
            transform:
              selectedThread.pinX > 0.62
                ? selectedThread.pinY < 0.3
                  ? "translate(-112%, 12%)"
                  : "translate(-112%, -112%)"
                : selectedThread.pinY < 0.3
                  ? "translate(20%, 12%)"
                  : "translate(20%, -112%)",
          }}
          className="pointer-events-none absolute z-10 w-60 max-w-[62vw] rounded-lg bg-surface p-3 shadow-float"
        >
          <div className="flex items-start gap-3">
            <Avatar
              name={selectedThread.authorName}
              src={selectedThread.imageSrc ?? undefined}
              size="sm"
              tone={toneForName(selectedThread.authorName)}
              decorative
            />
            <div className="min-w-0">
              <p className="text-body-small font-bold text-ink">{selectedThread.authorName}</p>
              <p className="mt-0.5 line-clamp-3 text-body-small font-medium text-ink">
                {selectedThread.body}
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );

  const surfaceContent = (() => {
    if (effectiveMode === "checking") {
      return (
        <div className="grid h-full place-items-center p-8">
          <div role="status" className="text-center">
            <span
              aria-hidden="true"
              className="mx-auto block h-11 w-11 animate-spin rounded-full border-4 border-border-lilac border-t-brand motion-reduce:animate-none"
            />
            <p className="mt-4 text-body-default font-bold text-ink">Checking this link…</p>
            <p className="mt-1 text-body-small font-medium text-ink-soft">
              We are checking whether this page can be shown here.
            </p>
          </div>
        </div>
      );
    }
    if (effectiveMode === "checkFailed") {
      return (
        <div className="grid h-full place-items-center p-8">
          <div className="max-w-md text-center">
            <h3 className="text-heading-4 font-bold text-ink">We could not check this link</h3>
            <p className="mt-2 text-body-default font-medium text-ink-soft">
              The check did not finish. You can open the live page in a new tab, or try the check
              again.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {targetUrl ? (
                <a
                  href={targetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-13.5 items-center rounded-full bg-brand px-fig-xl text-label-strong text-ink transition-colors hover:bg-brand-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  Open live page
                </a>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                loading={checking}
                loadingLabel="Checking again"
                onClick={() => void runCheck()}
              >
                Check again
              </Button>
            </div>
          </div>
        </div>
      );
    }
    if (effectiveMode === "cannotShow") {
      return (
        <div className="grid h-full place-items-center overflow-y-auto p-8">
          <div className="w-full max-w-md text-center">
            <h3 className="text-heading-4 font-bold text-ink">
              This project cannot show its live preview
            </h3>
            <p role="status" className="mt-2 text-body-default font-medium text-ink-soft">
              {framingReasonSentence ?? "This page could not be shown inside a frame here."} You can
              visit the page itself instead.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {targetUrl ? (
                <a
                  href={targetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-13.5 items-center rounded-full bg-brand px-fig-xl text-label-strong text-ink transition-colors hover:bg-brand-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  Open live page
                </a>
              ) : null}
            </div>
          </div>
        </div>
      );
    }
    if (effectiveMode === "embed") {
      return (
        <div ref={surfaceRef} className="relative h-full bg-warm">
          {targetUrl ? (
            <iframe
              key={targetUrl}
              title={`${title} live page preview`}
              src={targetUrl}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full border-0 bg-surface"
            />
          ) : null}
          {pinLayer}
        </div>
      );
    }
    return (
      <div className="h-full overflow-auto bg-warm">
        <div ref={surfaceRef} className="relative mx-auto w-full">
          {surfaceImageUrl ? (
            // Signed read addresses load straight from storage, so a plain image element avoids the optimizer.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={surfaceImageUrl}
              alt={`${title} preview image`}
              draggable={false}
              className="block h-auto w-full select-none"
            />
          ) : (
            <p role="alert" className="p-8 text-center text-body-default font-bold text-error">
              This image could not be loaded right now.
            </p>
          )}
          {pinLayer}
        </div>
      </div>
    );
  })();

  const mobilePanelClass = (panel: MobileTab) =>
    `${mobileTab === panel ? "block" : "hidden"} lg:block`;

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-canvas font-sans text-ink lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="absolute -right-24 -top-28 h-72 w-105 rounded-full bg-mint opacity-70" />
        <span className="absolute -left-28 bottom-10 h-80 w-80 rounded-full bg-lilac opacity-60" />
        <span className="absolute -right-16 top-1/3 h-64 w-64 rounded-full bg-peach opacity-60" />
        <span className="absolute left-1/3 top-24 h-28 w-44 rounded-full bg-butter-card opacity-50" />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-400 flex-wrap items-center justify-between gap-2 px-4 pt-5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2 sm:gap-4">
          <Link
            href="/"
            aria-label="Review It home"
            className="inline-flex min-h-11 items-center gap-2 rounded-full focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink sm:gap-3"
          >
            <LogoMark className="h-9 w-9 sm:h-10 sm:w-10" />
            <span className="text-heading-4 font-bold text-ink sm:text-heading-3">Review It</span>
          </Link>
          <Link
            href="/projects"
            className="inline-flex min-h-11 items-center gap-2 rounded-full px-2 text-body-small font-bold text-ink transition-colors hover:bg-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink sm:px-3"
          >
            <span aria-hidden="true" className="hidden rotate-180 sm:inline-flex">
              <ArrowRightIcon size={18} />
            </span>
            My projects
          </Link>
        </div>
        <div className="flex items-center gap-3">
          {viewer.loggedIn ? (
            <>
              <button
                type="button"
                disabled
                aria-label="Notifications coming later"
                className="inline-flex h-11 w-11 cursor-not-allowed items-center justify-center rounded-full bg-surface text-ink-muted shadow-subtle"
              >
                <BellIcon size={20} />
              </button>
              <button
                type="button"
                disabled
                aria-label="Account menu coming later"
                className="inline-flex h-11 w-11 cursor-not-allowed items-center justify-center rounded-full shadow-subtle"
              >
                <Avatar name={viewer.name ?? "Sharer"} src={viewer.imageSrc} size="md" decorative />
              </button>
            </>
          ) : (
            <Link
              href="/sign-in"
              className="inline-flex min-h-11 items-center rounded-full border border-border-lilac bg-surface px-5 text-body-small font-bold text-ink shadow-subtle transition-colors hover:bg-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Login
            </Link>
          )}
        </div>
      </header>

      <section
        aria-label="Project summary"
        className="relative z-10 mx-auto mt-4 w-full max-w-400 px-4 sm:px-6"
      >
        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border-soft bg-surface p-4 shadow-card sm:p-5">
          {thumbnailUrl ? (
            <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-md sm:h-20 sm:w-44">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={thumbnailUrl}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </div>
          ) : (
            <div
              aria-hidden="true"
              className="flex h-16 w-28 shrink-0 items-center justify-center rounded-md bg-lilac text-heading-2 font-bold text-ink sm:h-20 sm:w-44"
            >
              {initial}
            </div>
          )}
          <div className="min-w-0 flex-1 basis-64">
            <h1 className="break-words text-heading-2 font-bold text-ink">{title}</h1>
            <div className="mt-1.5 flex min-w-0 items-center gap-2">
              <span aria-hidden="true" className="shrink-0 text-ink-soft">
                <LinkIcon size={18} />
              </span>
              {targetUrl ? (
                <>
                  <span className="min-w-0 truncate text-body-small font-medium text-ink-soft">
                    {targetUrl}
                  </span>
                  <button
                    type="button"
                    aria-label="Copy live page address"
                    onClick={() => void onCopyAddress()}
                    className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink transition-colors hover:bg-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <CopyIcon size={18} />
                  </button>
                  {addressCopied ? (
                    <span
                      role="status"
                      className="shrink-0 text-body-small font-bold text-status-resolved-text"
                    >
                      Copied
                    </span>
                  ) : null}
                </>
              ) : (
                <span className="min-w-0 truncate text-body-small font-medium text-ink-soft">
                  {imageFileName ?? browserLabel}
                </span>
              )}
            </div>
          </div>
          <span aria-hidden="true" className="hidden h-12 w-px bg-border-warm lg:block" />
          <div className="flex items-center gap-3">
            <Avatar name={owner.name} src={owner.imageSrc} size="lg" decorative />
            <div className="min-w-0">
              <p className="truncate text-body-small font-bold text-ink">{owner.name}</p>
              <p className="flex items-center gap-1 text-caption font-medium text-ink-muted">
                Owner
                <button
                  type="button"
                  disabled
                  aria-label="Owner details coming later"
                  className="inline-flex h-6 w-6 cursor-not-allowed items-center justify-center text-ink-muted"
                >
                  <ChevronDownIcon size={14} />
                </button>
              </p>
            </div>
          </div>
          <span className="inline-flex h-10 items-center gap-2 rounded-full bg-status-resolved-bg px-4 text-sm font-bold text-status-resolved-text">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-current" />
            Active
          </span>
          <Button type="button" variant="secondary" className="h-11" onClick={() => void onShare()}>
            <LinkIcon size={18} />
            {sharedCopied ? "Copied" : "Share Link"}
          </Button>
          <button
            type="button"
            disabled
            aria-label="More actions coming later"
            className="inline-flex h-11 w-11 cursor-not-allowed items-center justify-center rounded-full border border-border-soft bg-surface text-ink-muted shadow-subtle"
          >
            <MoreIcon size={20} />
          </button>
        </div>
        {shareRotated && sharedCopied ? (
          <p role="status" className="mt-2 text-body-small font-bold text-status-resolved-text">
            New public link copied to your clipboard. This older project got a new link, so older
            copies no longer work.
          </p>
        ) : sharedCopied ? (
          <p role="status" className="mt-2 text-body-small font-bold text-status-resolved-text">
            Public link copied to your clipboard.
          </p>
        ) : shareFailed ? (
          <p role="status" className="mt-2 text-body-small font-bold text-error">
            We could not load the public link. Try again.
          </p>
        ) : null}
      </section>

      <nav
        aria-label="Preview panels"
        className="relative z-10 mx-auto mt-4 flex w-full max-w-400 gap-2 px-4 sm:px-6 lg:hidden"
      >
        {(["surface", "comments", "people"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            aria-pressed={mobileTab === tab}
            onClick={() => setMobileTab(tab)}
            className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-full px-4 text-body-small font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              mobileTab === tab
                ? "bg-brand text-ink"
                : "border border-border-lilac bg-surface text-ink hover:bg-warm"
            }`}
          >
            {tab === "surface" ? "Surface" : tab === "comments" ? "Comments" : "People"}
          </button>
        ))}
      </nav>

      <main className="relative z-10 mx-auto w-full max-w-400 flex-1 px-4 pb-6 pt-4 sm:px-6 lg:min-h-0">
        <div className="grid gap-4 lg:h-full lg:min-h-0 lg:grid-cols-[17rem_minmax(0,1fr)_23rem]">
          <aside
            aria-labelledby="people-heading"
            className={`${mobilePanelClass("people")} min-h-0 rounded-lg border border-border-soft bg-surface p-5 shadow-card lg:overflow-y-auto`}
          >
            <h2
              id="people-heading"
              className="flex items-center gap-2 text-heading-4 font-bold text-ink"
            >
              <EyeIcon size={20} />
              People
            </h2>
            <p className="mt-3 flex items-center gap-2 text-body-small font-medium text-ink-soft">
              <EyeIcon size={18} />
              Viewed coming later
            </p>
            <ul className="mt-5 flex flex-col gap-4">
              {visiblePeople.map((person) => (
                <li key={person.key} className="flex items-center gap-3">
                  <Avatar
                    name={person.name}
                    src={person.imageSrc}
                    size="md"
                    tone={toneForName(person.name)}
                    decorative
                  />
                  <div className="min-w-0">
                    <p className="truncate text-body-small font-bold text-ink">{person.name}</p>
                    <p className="text-caption font-medium text-ink-muted">
                      {person.isOwner ? "(Owner)" : `(${person.kindWord})`}
                      {person.lastCommentAt ? (
                        <>
                          {" · "}
                          <time dateTime={person.lastCommentAt}>
                            <TimeWords iso={person.lastCommentAt} nowMs={nowMs} />
                          </time>
                        </>
                      ) : null}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            {hiddenPeopleCount > 0 ? (
              <button
                type="button"
                aria-expanded={peopleExpanded}
                onClick={() => setPeopleExpanded((current) => !current)}
                className="mt-4 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-3 text-body-small font-bold text-ink transition-colors hover:bg-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <Avatar
                  name={people[4]?.name ?? "More"}
                  size="sm"
                  decorative
                  className="h-7 w-7 text-caption"
                />
                {peopleExpanded ? "Show fewer people" : `+${hiddenPeopleCount} more`}
              </button>
            ) : null}
            <div className="mt-6 border-t border-border-soft pt-5">
              <button
                type="button"
                disabled
                aria-label="Invite people coming later"
                className="inline-flex min-h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-full bg-lilac px-5 text-body-small font-bold text-ink-muted"
              >
                <PlusIcon size={18} />
                Invite People
              </button>
              <div className="mt-3">
                <Input
                  label="Invite people by email"
                  hideLabel
                  type="email"
                  placeholder="Enter email…"
                  variant="comment"
                  disabled
                  onSend={() => undefined}
                  sendLabel="Send invite coming later"
                />
              </div>
            </div>
          </aside>

          <section
            aria-labelledby="surface-heading"
            className={`${mobilePanelClass("surface")} h-[74dvh] min-h-0 lg:h-full`}
          >
            <div
              ref={windowRef}
              className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-border-soft bg-surface shadow-card"
            >
              <div className="flex items-center gap-3 border-b border-border-soft px-4 py-3">
                <span aria-hidden="true" className="flex shrink-0 items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-error" />
                  <span className="h-3 w-3 rounded-full bg-brand-butter" />
                  <span className="h-3 w-3 rounded-full bg-success" />
                </span>
                {targetUrl ? (
                  <a
                    href={targetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open live page in a new tab: ${targetUrl}`}
                    className="mx-auto flex h-11 min-w-0 w-full max-w-xl items-center justify-center gap-2 rounded-full bg-warm px-4 text-body-small font-medium text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <span aria-hidden="true" className="shrink-0 text-ink-soft">
                      <LockIcon size={16} />
                    </span>
                    <span className="min-w-0 truncate underline-offset-4 hover:underline">
                      {browserLabel}
                    </span>
                  </a>
                ) : (
                  <div className="mx-auto flex h-11 min-w-0 w-full max-w-xl items-center justify-center gap-2 rounded-full bg-warm px-4 text-body-small font-medium text-ink">
                    <span aria-hidden="true" className="shrink-0 text-ink-soft">
                      <LockIcon size={16} />
                    </span>
                    <span className="min-w-0 truncate">{browserLabel}</span>
                  </div>
                )}
                <button
                  type="button"
                  aria-label={isFullscreen ? "Exit fullscreen" : "Expand preview"}
                  aria-pressed={isFullscreen}
                  onClick={() => void toggleFullscreen()}
                  className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink transition-colors hover:bg-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <ExpandIcon size={20} />
                </button>
              </div>
              <h2 id="surface-heading" className="sr-only">
                Preview surface
              </h2>
              <div className="relative min-h-0 flex-1">
                {surfaceContent}
                {hasSurface ? (
                  <div
                    role="group"
                    aria-label="Commenting tools"
                    className="absolute bottom-4 left-4 z-20 flex items-center rounded-full bg-surface p-1.5 shadow-card"
                  >
                    {TOOLBAR_TOOLS.map(({ label, Icon }) => (
                      <button
                        key={label}
                        type="button"
                        disabled
                        aria-label={label}
                        className="inline-flex h-11 w-11 cursor-not-allowed items-center justify-center rounded-full text-ink-muted"
                      >
                        <Icon size={20} />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          <aside
            aria-labelledby="comments-heading"
            className={`${mobilePanelClass("comments")} flex min-h-0 flex-col rounded-lg border border-border-soft bg-surface shadow-card lg:overflow-hidden`}
          >
            <div className="px-5 pt-4">
              <h2 id="comments-heading" className="sr-only">
                Comments
              </h2>
              <div
                className="flex items-center gap-5 border-b border-border-soft"
                role="group"
                aria-label="Comment panels"
              >
                <button
                  type="button"
                  aria-current="true"
                  className="-mb-px inline-flex items-center gap-2 border-b-[3px] border-brand pb-3 text-body-small font-bold text-ink"
                >
                  Comments
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-peach-card px-1.5 text-caption font-bold text-ink">
                    {rootCount}
                  </span>
                </button>
                <button
                  type="button"
                  disabled
                  aria-label="Activity coming later"
                  className="-mb-px cursor-not-allowed border-b-[3px] border-transparent pb-3 text-body-small font-bold text-ink-muted"
                >
                  Activity
                </button>
                <button
                  type="button"
                  disabled
                  aria-label="Details coming later"
                  className="-mb-px cursor-not-allowed border-b-[3px] border-transparent pb-3 text-body-small font-bold text-ink-muted"
                >
                  Details
                </button>
                <button
                  type="button"
                  disabled
                  aria-label="Expand comments coming later"
                  className="mb-2 ml-auto inline-flex h-11 w-11 cursor-not-allowed items-center justify-center rounded-full text-ink-muted"
                >
                  <ExpandIcon size={18} />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 lg:max-h-none">
              {threads.length === 0 ? (
                <div className="py-10 text-center">
                  <span aria-hidden="true" className="mx-auto flex w-fit text-ink-muted">
                    <MessageIcon size={28} />
                  </span>
                  <p className="mt-3 text-body-default font-bold text-ink">No comments yet</p>
                  <p className="mt-1 text-body-small font-medium text-ink-soft">
                    Pins and replies will show up here.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-6">
                  {threads.map((thread) => {
                    const selected = selectedPinId === thread.id;
                    return (
                      <article
                        key={thread.id}
                        ref={(element) => {
                          if (element) {
                            threadRefs.current.set(thread.id, element);
                          } else {
                            threadRefs.current.delete(thread.id);
                          }
                        }}
                        data-pin-id={thread.id}
                        onClick={() => selectFromThread(thread.id)}
                        className={`cursor-pointer rounded-lg p-3 transition-colors ${
                          selected ? "bg-warm outline-3 outline-brand" : "hover:bg-warm"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <Avatar
                            name={thread.authorName}
                            src={thread.imageSrc ?? undefined}
                            size="md"
                            tone={toneForName(thread.authorName)}
                            decorative
                          />
                          <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-baseline gap-x-2">
                              <span className="text-body-small font-bold text-ink">
                                {thread.authorName}
                              </span>
                              <span className="text-caption font-medium text-ink-muted">
                                {thread.authorKind === "SHARER" ? "Sharer" : "Client"}
                              </span>
                              <time
                                dateTime={thread.createdAt}
                                className="text-caption font-medium text-ink-muted"
                              >
                                <TimeWords iso={thread.createdAt} nowMs={nowMs} />
                              </time>
                            </p>
                            {thread.status === "RESOLVED" ? (
                              <p className="mt-0.5 text-caption font-bold text-status-resolved-text">
                                Resolved
                              </p>
                            ) : null}
                            <p className="mt-1 whitespace-pre-wrap break-words text-body-small font-medium text-ink">
                              {thread.body}
                            </p>
                            <div className="mt-2 flex items-center gap-5">
                              <button
                                type="button"
                                disabled
                                aria-label="Like coming later"
                                className="inline-flex min-h-11 cursor-not-allowed items-center gap-1.5 text-ink-muted"
                              >
                                <HeartIcon size={18} />
                              </button>
                              <button
                                type="button"
                                disabled
                                aria-label="Reply coming later"
                                className="inline-flex min-h-11 cursor-not-allowed items-center gap-1.5 text-body-small font-bold text-ink-muted"
                              >
                                <ReplyIcon size={16} />
                                Reply
                              </button>
                            </div>
                          </div>
                          <button
                            type="button"
                            aria-label={`Show pin from ${thread.authorName}`}
                            aria-pressed={selected}
                            onClick={(event) => {
                              event.stopPropagation();
                              selectFromThread(thread.id);
                            }}
                            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-brand transition-colors hover:bg-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                          >
                            <PinIcon size={20} />
                          </button>
                        </div>
                        {thread.replies.length > 0 ? (
                          <div className="ml-13 mt-3 flex flex-col gap-3">
                            {thread.replies.map((reply) => (
                              <div key={reply.id} className="rounded-lg bg-warm p-3">
                                <div className="flex items-start gap-2.5">
                                  <Avatar
                                    name={reply.authorName}
                                    src={reply.imageSrc ?? undefined}
                                    size="sm"
                                    tone={toneForName(reply.authorName)}
                                    decorative
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p className="flex flex-wrap items-baseline gap-x-2">
                                      <span className="text-body-small font-bold text-ink">
                                        {reply.authorName}
                                      </span>
                                      <span className="text-caption font-medium text-ink-muted">
                                        {reply.authorKind === "SHARER" ? "Sharer" : "Client"}
                                      </span>
                                      <time
                                        dateTime={reply.createdAt}
                                        className="text-caption font-medium text-ink-muted"
                                      >
                                        <TimeWords iso={reply.createdAt} nowMs={nowMs} />
                                      </time>
                                    </p>
                                    <p className="mt-1 whitespace-pre-wrap break-words text-body-small font-medium text-ink">
                                      {reply.body}
                                    </p>
                                    <div className="mt-1.5 flex items-center gap-5">
                                      <button
                                        type="button"
                                        disabled
                                        aria-label="Reply coming later"
                                        className="inline-flex min-h-11 cursor-not-allowed items-center gap-1.5 text-body-small font-bold text-ink-muted"
                                      >
                                        <ReplyIcon size={16} />
                                        Reply
                                      </button>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled
                                    aria-label="Reply actions coming later"
                                    className="inline-flex h-11 w-11 shrink-0 cursor-not-allowed items-center justify-center rounded-full text-ink-muted"
                                  >
                                    <MoreIcon size={18} />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 border-t border-border-soft p-4">
              {viewer.loggedIn && viewer.name ? (
                <Avatar name={viewer.name} src={viewer.imageSrc} size="md" decorative />
              ) : null}
              <div className="min-w-0 flex-1">
                <Input
                  label="Add a comment"
                  hideLabel
                  placeholder="Add a comment"
                  variant="comment"
                  disabled
                  onSend={() => undefined}
                  sendLabel="Send comment coming later"
                />
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
