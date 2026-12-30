import type { Metadata } from "next";
import { AppHeader } from "@/components/app/app-header";
import { requireSessionUser } from "@/lib/session";
import { NewProjectForm } from "./new-project-form";

export const instant = false;

export const metadata: Metadata = {
  title: "Create project · Review It",
  description: "Create a project with a live preview or an uploaded image.",
};

export default async function NewProjectPage() {
  await requireSessionUser("/projects/new");

  return (
    <div className="min-h-full flex-1 bg-canvas font-sans text-ink">
      <AppHeader />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-10 sm:px-6">
        <NewProjectForm />
      </main>
    </div>
  );
}
