"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Avatar, BellIcon, MessageIcon, PinIcon, SignOutIcon, UserIcon } from "@/components/ui";
import { signOut } from "@/lib/auth-client";

const menuItemClass =
  "flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-left text-body-small font-bold text-ink transition-colors hover:bg-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:text-ink-muted disabled:hover:bg-transparent";

function safeAvatarSrc(value: string | null | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  if (value.startsWith("/") || value.startsWith("https://") || value.startsWith("data:image/")) {
    return value;
  }
  return undefined;
}

export type ProfileUser = {
  name: string;
  image?: string | null;
};

export function ProfileControls({ user }: { user: ProfileUser }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    menuPanelRef.current?.focus();

    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !menuWrapRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    }

    function onDocumentKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onDocumentKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onDocumentKeyDown);
    };
  }, [menuOpen]);

  async function onSignOut() {
    setMenuOpen(false);
    await signOut();
    router.refresh();
    router.push("/");
  }

  function onMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    const items = Array.from(
      menuPanelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ??
        [],
    );
    if (items.length === 0) {
      return;
    }
    event.preventDefault();
    if (event.key === "Home") {
      items[0]?.focus();
      return;
    }
    if (event.key === "End") {
      items[items.length - 1]?.focus();
      return;
    }
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex = (currentIndex + step + items.length) % items.length;
    items[nextIndex]?.focus();
  }

  function onMenuBlur(event: ReactFocusEvent<HTMLDivElement>) {
    if (
      event.relatedTarget instanceof Node &&
      !menuWrapRef.current?.contains(event.relatedTarget)
    ) {
      setMenuOpen(false);
    }
  }

  function onMenuButtonKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setMenuOpen(true);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled
        aria-label="Notifications coming later"
        className="inline-flex h-11 w-11 cursor-not-allowed items-center justify-center rounded-full bg-surface text-ink-muted shadow-subtle"
      >
        <BellIcon size={20} />
      </button>
      <div ref={menuWrapRef} className="relative" onBlur={onMenuBlur}>
        <button
          ref={menuButtonRef}
          type="button"
          aria-label={`Account menu for ${user.name}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? "account-menu" : undefined}
          onClick={() => setMenuOpen((open) => !open)}
          onKeyDown={onMenuButtonKeyDown}
          className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full shadow-subtle transition-shadow hover:shadow-card focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <Avatar
            name={user.name || "Sharer"}
            src={safeAvatarSrc(user.image)}
            size="md"
            decorative
          />
        </button>
        {menuOpen ? (
          <div
            ref={menuPanelRef}
            id="account-menu"
            role="menu"
            aria-label="Account menu"
            tabIndex={-1}
            onKeyDown={onMenuKeyDown}
            className="absolute right-0 top-full z-30 mt-2 w-60 rounded-lg border border-border-soft bg-surface p-2 shadow-card focus:outline-none"
          >
            <p className="break-words px-3 pb-2 pt-1.5 text-body-small font-bold text-ink">
              {user.name}
            </p>
            <div role="separator" className="border-t border-border-soft" />
            <button
              type="button"
              role="menuitem"
              disabled
              aria-label="Profile coming later"
              className={menuItemClass}
            >
              <UserIcon size={18} />
              <span>Profile</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled
              aria-label="Messages coming later"
              className={menuItemClass}
            >
              <MessageIcon size={18} />
              <span>Messages</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled
              aria-label="My reviews coming later"
              className={menuItemClass}
            >
              <PinIcon size={18} />
              <span>My reviews</span>
            </button>
            <div role="separator" className="my-1.5 border-t border-border-soft" />
            <button type="button" role="menuitem" onClick={onSignOut} className={menuItemClass}>
              <SignOutIcon size={18} />
              <span>Sign out</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
