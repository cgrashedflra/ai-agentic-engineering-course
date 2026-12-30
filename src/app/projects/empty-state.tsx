"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";

export function EmptyStateCreate() {
  const router = useRouter();
  return (
    <div className="rounded-lg border border-border-soft bg-surface p-8 text-center shadow-card sm:p-12">
      <p aria-hidden="true" className="font-hand text-handwritten-accent text-brand-secondary">
        Nothing here yet
      </p>
      <h2 className="mt-3 text-heading-2 font-bold text-ink">
        Your first project is one paste away
      </h2>
      <p className="mx-auto mt-3 max-w-md text-body-default font-medium text-ink-soft">
        Create a project with a live preview or an uploaded image, publish it, copy its public link
        once, and hand it to your client.
      </p>
      <div className="mt-8 flex justify-center">
        <Button type="button" onClick={() => router.push("/projects/new")}>
          Create your first project
        </Button>
      </div>
    </div>
  );
}
