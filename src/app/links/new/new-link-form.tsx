"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";
import {
  IMAGE_MAX_BYTES,
  PENDING_LINK_STORAGE_KEY,
  TITLE_MAX_LENGTH,
  defaultWebTitle,
  deriveImageTitle,
  normalizeWebUrl,
  validateClaimedImage,
  type ImageContentType,
} from "@/lib/links-shared";
import { confirmImageLink, createWebLink } from "../actions";

type Mode = "web" | "image";

type ResultState = { kind: "created"; publicUrl: string } | { kind: "alreadyCreated" };

function claimedContentType(file: File): ImageContentType | null {
  const type = file.type.toLowerCase();
  if (type === "image/png" || type === "image/jpeg" || type === "image/webp") {
    return type;
  }
  const name = file.name.toLowerCase();
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  if (name.endsWith(".webp")) return "image/webp";
  return null;
}

function friendlySize(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function uploadWithProgress(
  url: string,
  file: File,
  contentType: string,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`upload failed with ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error("upload network error"));
    xhr.send(file);
  });
}

function readPendingLink(): string | null {
  try {
    const pending = window.sessionStorage.getItem(PENDING_LINK_STORAGE_KEY);
    if (!pending) {
      return null;
    }
    return normalizeWebUrl(pending);
  } catch {
    return null;
  }
}

const emptySubscribe = () => () => {};

export function NewLinkForm() {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  if (!mounted) {
    return (
      <div>
        <h1 className="text-heading-1 font-bold text-ink">Create a link</h1>
        <p role="status" className="mt-3 text-body-default font-medium text-ink-soft">
          Loading the form…
        </p>
      </div>
    );
  }
  return <NewLinkFormInner initialPendingLink={readPendingLink()} />;
}

function NewLinkFormInner({ initialPendingLink }: { initialPendingLink: string | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("web");

  const [targetUrl, setTargetUrl] = useState(() => initialPendingLink ?? "");
  const [webTitle, setWebTitle] = useState(() =>
    initialPendingLink ? defaultWebTitle(initialPendingLink) : "",
  );
  const [urlError, setUrlError] = useState<string | undefined>(undefined);
  const [webTitleError, setWebTitleError] = useState<string | undefined>(undefined);

  const [file, setFile] = useState<File | null>(null);
  const [imageTitle, setImageTitle] = useState("");
  const [fileError, setFileError] = useState<string | undefined>(undefined);
  const [imageTitleError, setImageTitleError] = useState<string | undefined>(undefined);

  const [clientRequestId, setClientRequestId] = useState(() => crypto.randomUUID());
  const [stagingKey, setStagingKey] = useState<string | null>(null);
  const [result, setResult] = useState<ResultState | null>(null);
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);

  const busy = busyLabel !== null;

  function clearPendingLink() {
    try {
      window.sessionStorage.removeItem(PENDING_LINK_STORAGE_KEY);
    } catch {
      // Storage can be unavailable. Nothing else to do.
    }
  }

  function startFreshAttempt() {
    setClientRequestId(crypto.randomUUID());
    setStagingKey(null);
    setResult(null);
    setFormError(undefined);
    setCopied(false);
    setProgress(null);
    setFile(null);
    setFileInputKey((key) => key + 1);
    setTargetUrl("");
    setWebTitle("");
    setImageTitle("");
    setUrlError(undefined);
    setWebTitleError(undefined);
    setFileError(undefined);
    setImageTitleError(undefined);
  }

  async function copyPublicLink(publicUrl: string) {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      return;
    } catch {
      // Fall through to a manual select copy.
    }
    const area = document.createElement("textarea");
    area.value = publicUrl;
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
      setCopied(true);
    } catch {
      setCopied(false);
    }
    area.remove();
  }

  async function onWebSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);
    setResult(null);

    const normalized = normalizeWebUrl(targetUrl);
    let hasError = false;
    if (!targetUrl.trim()) {
      setUrlError("Paste a web address first.");
      hasError = true;
    } else if (!normalized) {
      setUrlError("Enter a valid web address.");
      hasError = true;
    } else {
      setUrlError(undefined);
    }
    if (webTitle.trim().length > TITLE_MAX_LENGTH) {
      setWebTitleError("Keep the title to 120 characters.");
      hasError = true;
    } else {
      setWebTitleError(undefined);
    }
    if (hasError || !normalized) {
      return;
    }

    setBusyLabel("Creating link");
    try {
      const outcome = await createWebLink({
        title: webTitle.trim() || undefined,
        targetUrl: normalized,
        clientRequestId,
      });
      if (outcome.kind === "created") {
        clearPendingLink();
        setResult({ kind: "created", publicUrl: outcome.publicUrl });
      } else if (outcome.kind === "alreadyCreated") {
        clearPendingLink();
        setResult({ kind: "alreadyCreated" });
      } else {
        setUrlError(outcome.fieldErrors.targetUrl);
        setWebTitleError(outcome.fieldErrors.title);
        setFormError(outcome.formError);
      }
    } catch {
      setFormError("We could not create that link. Try again.");
    } finally {
      setBusyLabel(null);
    }
  }

  async function onImageSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);
    setResult(null);

    if (!file) {
      setFileError("Choose a PNG, JPEG, or WebP image first.");
      return;
    }
    const contentType = claimedContentType(file);
    const claimedError = validateClaimedImage({
      contentType: contentType ?? "application/octet-stream",
      sizeBytes: file.size,
    });
    if (claimedError) {
      setFileError(claimedError);
      return;
    }
    if (!contentType) {
      setFileError("Choose a PNG, JPEG, or WebP image.");
      return;
    }
    if (imageTitle.trim().length > TITLE_MAX_LENGTH) {
      setImageTitleError("Keep the title to 120 characters.");
      return;
    }
    setFileError(undefined);
    setImageTitleError(undefined);
    type UploadSlotResponse = {
      uploadUrl?: string;
      stagingKey?: string;
      formError?: string;
      fieldErrors?: Record<string, string>;
    };

    let activeStagingKey = stagingKey;
    try {
      if (!stagingKey) {
        setBusyLabel("Preparing upload");
        const response = await fetch("/api/links/upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            contentType,
            sizeBytes: file.size,
            clientRequestId,
          }),
        });
        const body = (await response.json().catch(() => ({}))) as UploadSlotResponse;
        if (response.status === 401) {
          router.push(
            `/sign-in?redirectTo=${encodeURIComponent("/links/new")}&reason=session-ended`,
          );
          return;
        }
        if (!response.ok || !body.uploadUrl || !body.stagingKey) {
          setFileError(body.fieldErrors?.contentType ?? body.fieldErrors?.sizeBytes);
          setFormError(body.formError ?? "We could not start that upload. Try again.");
          return;
        }

        setBusyLabel("Uploading image");
        setProgress(0);
        try {
          await uploadWithProgress(body.uploadUrl, file, contentType, setProgress);
        } catch {
          setFormError("That upload did not finish. Pick the file again, or retry.");
          return;
        }
        activeStagingKey = body.stagingKey;
        setStagingKey(body.stagingKey);
        setProgress(null);
      }

      setBusyLabel("Finishing link");
      const outcome = await confirmImageLink({
        stagingKey: activeStagingKey ?? "",
        clientRequestId,
        title: imageTitle.trim() || undefined,
        fileName: file.name,
      });
      if (outcome.kind === "created") {
        clearPendingLink();
        setResult({ kind: "created", publicUrl: outcome.publicUrl });
      } else if (outcome.kind === "alreadyCreated") {
        clearPendingLink();
        setResult({ kind: "alreadyCreated" });
      } else {
        setImageTitleError(outcome.fieldErrors.title);
        setFormError(outcome.formError ?? "We could not save that image link. Retry to finish.");
        if (outcome.fieldErrors.stagingKey) {
          setStagingKey(null);
        }
      }
    } catch {
      setFormError("We could not create that image link. Try again.");
    } finally {
      setBusyLabel(null);
      setProgress(null);
    }
  }

  function onFileChosen(chosen: File | null) {
    setFile(chosen);
    setFileError(undefined);
    setStagingKey(null);
    if (chosen) {
      setImageTitle((current) => (current.trim() ? current : deriveImageTitle(chosen.name)));
    }
  }

  return (
    <div>
      <h1 className="text-heading-1 font-bold text-ink">Create a link</h1>
      <p className="mt-3 max-w-xl text-body-default font-medium text-ink-soft">
        Pick a live page or an image. You will copy the public link once, right after creating it.
      </p>

      <div
        role="group"
        aria-label="Link type"
        className="mt-8 inline-flex rounded-full border border-border-soft bg-surface p-1 shadow-sm"
      >
        <button
          type="button"
          aria-pressed={mode === "web"}
          disabled={busy}
          onClick={() => {
            setMode("web");
            setFormError(undefined);
          }}
          className={
            "inline-flex min-h-11 cursor-pointer items-center rounded-full px-5 text-body-small font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed " +
            (mode === "web" ? "bg-brand text-ink" : "text-ink hover:bg-warm")
          }
        >
          Live page
        </button>
        <button
          type="button"
          aria-pressed={mode === "image"}
          disabled={busy}
          onClick={() => {
            setMode("image");
            setFormError(undefined);
          }}
          className={
            "inline-flex min-h-11 cursor-pointer items-center rounded-full px-5 text-body-small font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed " +
            (mode === "image" ? "bg-brand text-ink" : "text-ink hover:bg-warm")
          }
        >
          Image
        </button>
      </div>

      {result ? (
        <section
          aria-labelledby="link-result-heading"
          className="mt-8 rounded-lg border border-border-soft bg-surface p-6 shadow-card sm:p-8"
        >
          {result.kind === "created" ? (
            <>
              <h2 id="link-result-heading" className="text-heading-2 font-bold text-ink">
                Your link is ready
              </h2>
              <p className="mt-3 text-body-default font-bold text-ink">
                Keep this link now. You will not see it again.
              </p>
              <p className="mt-2 break-all rounded-md bg-warm px-4 py-3 text-body-small font-medium text-ink">
                {result.publicUrl}
              </p>
              <p className="mt-3 text-body-small font-medium text-ink-soft">
                It starts working once the preview page ships. Until then it shows as not found,
                which is expected for now.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button type="button" onClick={() => copyPublicLink(result.publicUrl)}>
                  {copied ? "Copied" : "Copy link"}
                </Button>
                <Button type="button" variant="secondary" onClick={startFreshAttempt}>
                  Create another link
                </Button>
                <Link
                  href="/links"
                  className="inline-flex h-13.5 items-center rounded-full border border-border-lilac bg-surface px-fig-xl text-label-strong text-ink transition-colors hover:bg-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  See your links
                </Link>
              </div>
              {copied ? (
                <p role="status" className="mt-3 text-body-small font-bold text-resolved">
                  Copied to your clipboard.
                </p>
              ) : null}
            </>
          ) : (
            <>
              <h2 id="link-result-heading" className="text-heading-2 font-bold text-ink">
                This link was already created
              </h2>
              <p className="mt-3 text-body-default font-medium text-ink-soft">
                That retry used the same attempt, so no second link was made and the public link is
                not shown again. Check your list for the link you created.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/links"
                  className="inline-flex h-13.5 items-center rounded-full bg-brand px-fig-xl text-label-strong text-ink transition-colors hover:bg-brand-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  See your links
                </Link>
                <Button type="button" variant="secondary" onClick={startFreshAttempt}>
                  Create another link
                </Button>
              </div>
            </>
          )}
        </section>
      ) : mode === "web" ? (
        <form
          onSubmit={onWebSubmit}
          noValidate
          className="mt-8 rounded-lg border border-border-soft bg-surface p-6 shadow-card sm:p-8"
        >
          <h2 className="text-heading-3 font-bold text-ink">Link to a live page</h2>
          <div className="mt-6 flex flex-col gap-5">
            <Input
              label="Web address"
              type="text"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="yourproject.com/page"
              value={targetUrl}
              onChange={(event) => setTargetUrl(event.target.value)}
              error={urlError}
              hint="We add https when you leave the scheme off."
              disabled={busy}
            />
            <Input
              label="Title (optional)"
              type="text"
              value={webTitle}
              onChange={(event) => setWebTitle(event.target.value)}
              error={webTitleError}
              hint="Leave blank and we suggest one from the site name. Up to 120 characters."
              variant="comment"
              disabled={busy}
            />
          </div>
          {formError ? (
            <p role="alert" className="mt-5 text-body-small font-bold text-error">
              {formError}
            </p>
          ) : null}
          <div className="mt-7">
            <Button
              type="submit"
              loading={busy}
              loadingLabel={busyLabel ?? "Creating link"}
              className="w-full sm:w-auto"
            >
              Create link
            </Button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={onImageSubmit}
          noValidate
          className="mt-8 rounded-lg border border-border-soft bg-surface p-6 shadow-card sm:p-8"
        >
          <h2 className="text-heading-3 font-bold text-ink">Link to an image</h2>
          <div className="mt-6 flex flex-col gap-5">
            <div>
              <label htmlFor="image-file" className="mb-fig-xs block text-label-strong text-ink">
                Image file
              </label>
              <input
                key={fileInputKey}
                id="image-file"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={busy}
                aria-invalid={Boolean(fileError)}
                aria-describedby={fileError ? "image-file-error" : "image-file-hint"}
                onChange={(event) => onFileChosen(event.target.files?.[0] ?? null)}
                className="w-full rounded-full border-2 border-border-lilac bg-surface px-5 py-3 text-body-small font-medium text-ink outline-none file:mr-4 file:cursor-pointer file:rounded-full file:border-0 file:bg-brand file:px-4 file:py-2 file:text-body-small file:font-bold file:text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:bg-warm"
              />
              <p id="image-file-hint" className="mt-fig-xs text-caption text-ink-muted">
                PNG, JPEG, or WebP, up to 10 MB.
              </p>
              {fileError ? (
                <p
                  id="image-file-error"
                  role="alert"
                  className="mt-fig-xs text-caption font-medium text-error"
                >
                  {fileError}
                </p>
              ) : null}
              {file ? (
                <p role="status" className="mt-3 text-body-small font-bold text-ink">
                  {file.name} · {friendlySize(file.size)}
                  {file.size > IMAGE_MAX_BYTES ? " · too large" : ""}
                </p>
              ) : null}
            </div>
            {progress !== null ? (
              <div>
                <p className="text-body-small font-bold text-ink">Uploading your image…</p>
                <div
                  role="progressbar"
                  aria-valuenow={progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Upload progress"
                  className="mt-2 h-3 overflow-hidden rounded-full bg-disabled-fill"
                >
                  <div className="h-full bg-brand" style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-1 text-caption font-medium text-ink-muted">{progress}%</p>
              </div>
            ) : null}
            <Input
              label="Title (optional)"
              type="text"
              value={imageTitle}
              onChange={(event) => setImageTitle(event.target.value)}
              error={imageTitleError}
              hint="Leave blank and we suggest one from the file name. Up to 120 characters."
              variant="comment"
              disabled={busy}
            />
          </div>
          {formError ? (
            <p role="alert" className="mt-5 text-body-small font-bold text-error">
              {formError}
            </p>
          ) : null}
          <div className="mt-7">
            <Button
              type="submit"
              loading={busy}
              loadingLabel={busyLabel ?? "Creating link"}
              className="w-full sm:w-auto"
            >
              {stagingKey ? "Retry finishing link" : "Upload and create link"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
