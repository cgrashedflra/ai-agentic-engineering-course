import type { Metadata } from "next";
import { AppHeader } from "@/components/app/app-header";
import { requireSessionUser } from "@/lib/session";
import { NewLinkForm } from "./new-link-form";

export const instant = false;

export const metadata: Metadata = {
  title: "Create link · Review It",
  description: "Create a share link to a live page or an uploaded image.",
};

export default async function NewLinkPage() {
  await requireSessionUser("/links/new");

  return (
    <div className="min-h-full flex-1 bg-canvas font-sans text-ink">
      <AppHeader />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-10 sm:px-6">
        <NewLinkForm />
      </main>
    </div>
  );
}
