"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { Button, CheckIcon, CloseIcon, CopyIcon, Input } from "@/components/ui";
import type { ProjectResult } from "@/lib/projects";
import {
  IMAGE_MAX_BYTES,
  PENDING_PROJECT_STORAGE_KEY,
  TITLE_MAX_LENGTH,
  defaultWebTitle,
  deriveFinalImageKey,
  deriveImageSideStatus,
  deriveLiveSideStatus,
  normalizeWebUrl,
  projectSideStatusWords,
  validateClaimedImage,
  type ImageContentType,
} from "@/lib/projects-shared";
import {
  deleteDraftProject,
  publishImageProject,
  publishLiveProject,
  saveImageDraft,
  saveLiveDraft,
} from "../actions";

type Mode = "live" | "image";

type ResultState =
  { kind: "published"; publicUrl: string; title: string } | { kind: "alreadyPublished" };

export type AttachedImageInfo = {
  storageKey: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  width: number;
  height: number;
  thumbnailUrl?: string;
};

export type FinishDraftInitial = {
  id: string;
  title: string;
  description?: string;
  targetUrl?: string;
  framingAllowed?: boolean | null;
  reasonSentence?: string;
  image?: Omit<AttachedImageInfo, "thumbnailUrl">;
  attachedThumbnailUrl?: string;
};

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
        return;
      }
      reject(new Error(`upload failed with ${xhr.status}`));
    };
    xhr.onerror = () => reject(new Error("upload network error"));
    xhr.send(file);
  });
}

function readPendingProject(): string | null {
  try {
    const pending = window.sessionStorage.getItem(PENDING_PROJECT_STORAGE_KEY);
    if (!pending) {
      return null;
    }
    return normalizeWebUrl(pending);
  } catch {
    return null;
  }
}

const emptySubscribe = () => () => {};

export function NewProjectForm({ initialDraft }: { initialDraft?: FinishDraftInitial }) {
  const router = useRouter();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  if (!mounted) {
    return (
      <div>
        <h1 className="text-heading-1 font-bold text-ink">
          {initialDraft ? "Finish your draft project" : "Create a project"}
        </h1>
        <p role="status" className="mt-3 text-body-default font-medium text-ink-soft">
          Loading the form…
        </p>
      </div>
    );
  }
  return (
    <NewProjectFormInner
      key={router.bfcacheId}
      initialPendingLink={initialDraft ? null : readPendingProject()}
      initialDraft={initialDraft}
    />
  );
}

type FramingViewState = { framingAllowed: boolean; reasonSentence?: string } | null;

// The state a later visit to this route should start from. With Cache
// Components, navigation hides this page with Activity instead of unmounting
// it, so state is reset to this snapshot whenever the page is hidden. A fresh
// create page always starts blank; only a saved draft reopened from My
// projects (the finish page) restores its saved values.
type EntrySnapshot = {
  mode: Mode;
  title: string;
  description: string;
  targetUrl: string;
  attached: AttachedImageInfo | null;
  framingView: FramingViewState;
  draftId: string | null;
};

function blankEntrySnapshot(): EntrySnapshot {
  return {
    mode: "live",
    title: "",
    description: "",
    targetUrl: "",
    attached: null,
    framingView: null,
    draftId: null,
  };
}

type FormValueSnapshot = {
  mode: Mode;
  title: string;
  description: string;
  targetUrl: string;
  attached: AttachedImageInfo | null;
  framingView: FramingViewState;
  draftId: string | null;
  draftSaved: boolean;
  hasResult: boolean;
  busyLabel: string | null;
  showDiscardConfirm: boolean;
  formError: string | undefined;
  titleError: string | undefined;
  descriptionError: string | undefined;
  urlError: string | undefined;
  fileError: string | undefined;
  checkFailedSentence: string | undefined;
  copied: boolean;
  progress: number | null;
  stagingKey: string | null;
  hasFile: boolean;
};

function valueSnapshot(values: FormValueSnapshot): FormValueSnapshot {
  return {
    mode: values.mode,
    title: values.title,
    description: values.description,
    targetUrl: values.targetUrl,
    attached: values.attached,
    framingView: values.framingView,
    draftId: values.draftId,
    draftSaved: values.draftSaved,
    hasResult: values.hasResult,
    busyLabel: values.busyLabel,
    showDiscardConfirm: values.showDiscardConfirm,
    formError: values.formError,
    titleError: values.titleError,
    descriptionError: values.descriptionError,
    urlError: values.urlError,
    fileError: values.fileError,
    checkFailedSentence: values.checkFailedSentence,
    copied: values.copied,
    progress: values.progress,
    stagingKey: values.stagingKey,
    hasFile: values.hasFile,
  };
}

function draftEntrySnapshot(draft: FinishDraftInitial): EntrySnapshot {
  return {
    mode: draft.image ? "image" : "live",
    title: draft.title,
    description: draft.description ?? "",
    targetUrl: draft.targetUrl ?? "",
    attached: draft.image
      ? {
          ...draft.image,
          ...(draft.attachedThumbnailUrl ? { thumbnailUrl: draft.attachedThumbnailUrl } : {}),
        }
      : null,
    framingView:
      draft.framingAllowed === null || draft.framingAllowed === undefined
        ? null
        : {
            framingAllowed: draft.framingAllowed,
            ...(draft.reasonSentence ? { reasonSentence: draft.reasonSentence } : {}),
          },
    draftId: draft.id,
  };
}

function mountValueSnapshot(
  initialDraft: FinishDraftInitial | undefined,
  initialPendingLink: string | null,
): FormValueSnapshot {
  const entry = initialDraft ? draftEntrySnapshot(initialDraft) : blankEntrySnapshot();
  return valueSnapshot({
    mode: entry.mode,
    title: initialDraft
      ? initialDraft.title
      : initialPendingLink
        ? defaultWebTitle(initialPendingLink)
        : "",
    description: initialDraft?.description ?? "",
    targetUrl: initialDraft?.targetUrl ?? initialPendingLink ?? "",
    attached: entry.attached,
    framingView: entry.framingView,
    draftId: entry.draftId,
    draftSaved: false,
    hasResult: false,
    busyLabel: null,
    showDiscardConfirm: false,
    formError: undefined,
    titleError: undefined,
    descriptionError: undefined,
    urlError: undefined,
    fileError: undefined,
    checkFailedSentence: undefined,
    copied: false,
    progress: null,
    stagingKey: null,
    hasFile: false,
  });
}

function NewProjectFormInner({
  initialPendingLink,
  initialDraft,
}: {
  initialPendingLink: string | null;
  initialDraft?: FinishDraftInitial;
}) {
  const router = useRouter();
  const entrySnapshotRef = useRef<EntrySnapshot | null>(null);
  if (entrySnapshotRef.current === null) {
    entrySnapshotRef.current = initialDraft
      ? draftEntrySnapshot(initialDraft)
      : blankEntrySnapshot();
  }
  const mountSnapshotRef = useRef<FormValueSnapshot | null>(null);
  if (mountSnapshotRef.current === null) {
    mountSnapshotRef.current = mountValueSnapshot(initialDraft, initialPendingLink);
  }
  const latestSnapshotRef = useRef<FormValueSnapshot | null>(null);
  const [mode, setMode] = useState<Mode>(initialDraft?.image ? "image" : "live");

  const [title, setTitle] = useState(() =>
    initialDraft
      ? initialDraft.title
      : initialPendingLink
        ? defaultWebTitle(initialPendingLink)
        : "",
  );
  const [titleError, setTitleError] = useState<string | undefined>(undefined);
  const [description, setDescription] = useState(() => initialDraft?.description ?? "");
  const [descriptionError, setDescriptionError] = useState<string | undefined>(undefined);
  const [targetUrl, setTargetUrl] = useState(
    () => initialDraft?.targetUrl ?? initialPendingLink ?? "",
  );
  const [urlError, setUrlError] = useState<string | undefined>(undefined);

  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | undefined>(undefined);
  const [stagingKey, setStagingKey] = useState<string | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [attached, setAttached] = useState<AttachedImageInfo | null>(() =>
    initialDraft?.image
      ? {
          ...initialDraft.image,
          ...(initialDraft.attachedThumbnailUrl
            ? { thumbnailUrl: initialDraft.attachedThumbnailUrl }
            : {}),
        }
      : null,
  );

  const [framingView, setFramingView] = useState<FramingViewState>(() => {
    if (
      !initialDraft ||
      initialDraft.framingAllowed === null ||
      initialDraft.framingAllowed === undefined
    ) {
      return null;
    }
    return {
      framingAllowed: initialDraft.framingAllowed,
      ...(initialDraft.reasonSentence ? { reasonSentence: initialDraft.reasonSentence } : {}),
    };
  });
  const [checkFailedSentence, setCheckFailedSentence] = useState<string | undefined>(undefined);

  const [draftId, setDraftId] = useState<string | null>(initialDraft?.id ?? null);
  const [draftSaved, setDraftSaved] = useState(false);
  const [clientRequestId, setClientRequestId] = useState(() => crypto.randomUUID());
  const [result, setResult] = useState<ResultState | null>(null);
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const discardButtonRef = useRef<HTMLButtonElement>(null);

  const clearPendingProject = useCallback(() => {
    try {
      window.sessionStorage.removeItem(PENDING_PROJECT_STORAGE_KEY);
    } catch {
      // Storage can be unavailable. Nothing else to do.
    }
  }, []);

  const forgetEntryState = useCallback(() => {
    entrySnapshotRef.current = blankEntrySnapshot();
  }, []);

  const resetToEntryState = useCallback(() => {
    const entry = entrySnapshotRef.current;
    if (!entry) {
      return;
    }
    setMode(entry.mode);
    setTitle(entry.title);
    setDescription(entry.description);
    setTargetUrl(entry.targetUrl);
    setTitleError(undefined);
    setDescriptionError(undefined);
    setUrlError(undefined);
    setFileError(undefined);
    setFile(null);
    setStagingKey(null);
    setFileInputKey((key) => key + 1);
    setAttached(entry.attached ? { ...entry.attached } : null);
    setFramingView(entry.framingView ? { ...entry.framingView } : null);
    setCheckFailedSentence(undefined);
    setDraftId(entry.draftId);
    setDraftSaved(false);
    setClientRequestId(crypto.randomUUID());
    setResult(null);
    setFormError(undefined);
    setCopied(false);
    setProgress(null);
    setBusyLabel(null);
    setShowDiscardConfirm(false);
  }, []);

  useLayoutEffect(() => {
    latestSnapshotRef.current = valueSnapshot({
      mode,
      title,
      description,
      targetUrl,
      attached,
      framingView,
      draftId,
      draftSaved,
      hasResult: result !== null,
      busyLabel,
      showDiscardConfirm,
      formError,
      titleError,
      descriptionError,
      urlError,
      fileError,
      checkFailedSentence,
      copied,
      progress,
      stagingKey,
      hasFile: file !== null,
    });
  });

  // Activity hides this page on navigation instead of unmounting it, and the
  // layout-effect cleanup runs at hide time. Resetting here means unsaved
  // input, success and error states never resurrect on a later visit; only a
  // saved draft, reopened from My projects, brings its values back. An
  // untouched mount is left alone: navigation and streaming can hide and
  // re-show the page immediately after mount (for example after the sign-in
  // redirect that carries the landing link in), and that must not wipe the
  // values it arrived with.
  useLayoutEffect(() => {
    return () => {
      const mount = mountSnapshotRef.current;
      const latest = latestSnapshotRef.current;
      if (mount && latest && JSON.stringify(latest) === JSON.stringify(mount)) {
        return;
      }
      resetToEntryState();
    };
  }, [resetToEntryState]);

  // The landing-page carry-over prefills the mount that reads it; consuming
  // it here keeps a later fresh visit (new bfcacheId) from prefilling again.
  // The values already in state are untouched, and the hide guard above
  // protects them from internal hide/show cycles during streaming.
  useEffect(() => {
    if (initialPendingLink) {
      clearPendingProject();
    }
  }, [clearPendingProject, initialPendingLink]);

  useEffect(() => {
    if (!showDiscardConfirm) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setShowDiscardConfirm(false);
        discardButtonRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showDiscardConfirm]);

  const busy = busyLabel !== null;
  const liveStatus = deriveLiveSideStatus({
    hasLink: targetUrl.trim().length > 0,
    framingAllowed: framingView?.framingAllowed ?? null,
  });
  const imageStatus = deriveImageSideStatus(Boolean(file || attached));
  const showSideStatuses = Boolean(initialDraft || draftId);

  async function confirmDiscard() {
    setBusyLabel("Discarding project");
    try {
      if (draftId) {
        const deleted = await deleteDraftProject(draftId);
        if (!deleted) {
          setShowDiscardConfirm(false);
          setFormError("We could not discard this project. Try again.");
          return;
        }
      }
      clearPendingProject();
      forgetEntryState();
      resetToEntryState();
      setShowDiscardConfirm(false);
      router.push("/projects");
    } catch {
      setShowDiscardConfirm(false);
      setFormError("We could not discard this project. Try again.");
    } finally {
      setBusyLabel(null);
    }
  }

  function startFreshAttempt() {
    forgetEntryState();
    resetToEntryState();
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

  function validateTitle(): boolean {
    const trimmed = title.trim();
    if (!trimmed) {
      setTitleError("Give your project a title.");
      return false;
    }
    if (trimmed.length > TITLE_MAX_LENGTH) {
      setTitleError("Keep the title to 120 characters.");
      return false;
    }
    setTitleError(undefined);
    return true;
  }

  function normalizedLinkIfValid(): { ok: boolean; url: string | null } {
    const trimmed = targetUrl.trim();
    if (!trimmed) {
      setUrlError(undefined);
      return { ok: true, url: null };
    }
    const normalized = normalizeWebUrl(trimmed);
    if (!normalized) {
      setUrlError("Enter a valid web address.");
      return { ok: false, url: null };
    }
    setUrlError(undefined);
    return { ok: true, url: normalized };
  }

  function applyFieldErrors(outcome: Extract<ProjectResult, { kind: "error" }>) {
    setTitleError(outcome.fieldErrors.title);
    setDescriptionError(outcome.fieldErrors.description);
    setUrlError(outcome.fieldErrors.targetUrl);
    setFileError(outcome.fieldErrors.stagingKey);
    setFormError(outcome.formError);
    if (outcome.fieldErrors.stagingKey) {
      setStagingKey(null);
    }
  }

  function applyPublishOutcome(outcome: ProjectResult) {
    if (outcome.kind === "published") {
      clearPendingProject();
      forgetEntryState();
      setCheckFailedSentence(undefined);
      setResult({ kind: "published", publicUrl: outcome.publicUrl, title: title.trim() });
      return;
    }
    if (outcome.kind === "alreadyPublished") {
      clearPendingProject();
      forgetEntryState();
      setResult({ kind: "alreadyPublished" });
      return;
    }
    if (outcome.kind === "checkFailed") {
      setCheckFailedSentence(outcome.reasonSentence);
      setFramingView({ framingAllowed: false, reasonSentence: outcome.reasonSentence });
      if (outcome.projectId) {
        setDraftId(outcome.projectId);
      }
      return;
    }
    if (outcome.kind === "error") {
      applyFieldErrors(outcome);
    }
  }

  function applyDraftOutcome(
    outcome: ProjectResult,
    savedFile: File | null,
    usedStagingKey: string | null,
  ) {
    if (outcome.kind === "draftSaved") {
      clearPendingProject();
      setDraftId(outcome.projectId);
      setDraftSaved(true);
      setFormError(undefined);
      let nextAttached: AttachedImageInfo | null = attached;
      if (savedFile && usedStagingKey) {
        const finalKey = deriveFinalImageKey(usedStagingKey);
        const contentType = claimedContentType(savedFile);
        if (finalKey && contentType) {
          nextAttached = {
            storageKey: finalKey,
            fileName: savedFile.name,
            contentType,
            sizeBytes: savedFile.size,
            width: 0,
            height: 0,
            thumbnailUrl: URL.createObjectURL(savedFile),
          };
          setAttached(nextAttached);
          setFile(null);
          setStagingKey(null);
          setFileInputKey((key) => key + 1);
        }
      }
      // On the finish page, a saved draft is the state a later visit starts
      // from. On the fresh create page the entry stays blank; the saved draft
      // is reopened from My projects instead.
      if (initialDraft) {
        entrySnapshotRef.current = {
          mode,
          title: title.trim(),
          description: description.trim(),
          targetUrl: normalizeWebUrl(targetUrl.trim()) ?? targetUrl.trim(),
          attached: nextAttached ? { ...nextAttached } : null,
          framingView: framingView ? { ...framingView } : null,
          draftId: outcome.projectId,
        };
      }
      return;
    }
    if (outcome.kind === "alreadyPublished") {
      clearPendingProject();
      forgetEntryState();
      setResult({ kind: "alreadyPublished" });
      return;
    }
    if (outcome.kind === "error") {
      applyFieldErrors(outcome);
    }
  }

  async function ensureStaging(): Promise<string | null> {
    if (!file) {
      return null;
    }
    if (stagingKey) {
      return stagingKey;
    }
    const contentType = claimedContentType(file);
    const claimedError = validateClaimedImage({
      contentType: contentType ?? "application/octet-stream",
      sizeBytes: file.size,
    });
    if (claimedError || !contentType) {
      setFileError(claimedError ?? "Choose a PNG, JPEG, or WebP image.");
      return null;
    }
    setFileError(undefined);
    setBusyLabel("Preparing upload");
    try {
      const response = await fetch("/api/projects/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          contentType,
          sizeBytes: file.size,
          clientRequestId,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        uploadUrl?: string;
        stagingKey?: string;
        formError?: string;
        fieldErrors?: Record<string, string>;
      };
      if (response.status === 401) {
        router.push(
          `/sign-in?redirectTo=${encodeURIComponent(window.location.pathname)}&reason=session-ended`,
        );
        return null;
      }
      if (!response.ok || !body.uploadUrl || !body.stagingKey) {
        setFileError(body.fieldErrors?.contentType ?? body.fieldErrors?.sizeBytes);
        setFormError(body.formError ?? "We could not start that upload. Try again.");
        return null;
      }
      setBusyLabel("Uploading image");
      setProgress(0);
      try {
        await uploadWithProgress(body.uploadUrl, file, contentType, setProgress);
      } catch {
        setFormError("That upload did not finish. Pick the file again, or retry.");
        return null;
      }
      setStagingKey(body.stagingKey);
      setProgress(null);
      return body.stagingKey;
    } catch {
      setFormError("We could not start that upload. Try again.");
      return null;
    } finally {
      setBusyLabel(null);
      setProgress(null);
    }
  }

  async function onPublishLive(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);
    setDraftSaved(false);
    if (!validateTitle()) {
      return;
    }
    const link = normalizedLinkIfValid();
    if (!link.ok || !link.url) {
      if (!targetUrl.trim()) {
        setUrlError("Paste a web address first.");
      }
      return;
    }
    setTargetUrl(link.url);
    setBusyLabel("Checking your project");
    try {
      const outcome = await publishLiveProject({
        title: title.trim(),
        description: description.trim(),
        targetUrl: link.url,
        clientRequestId,
        ...(draftId ? { projectId: draftId } : {}),
      });
      applyPublishOutcome(outcome);
    } catch {
      setFormError("We could not publish that project. Try again.");
    } finally {
      setBusyLabel(null);
    }
  }

  async function onSaveLiveDraft() {
    setFormError(undefined);
    if (!validateTitle()) {
      return;
    }
    const link = normalizedLinkIfValid();
    if (!link.ok) {
      return;
    }
    setBusyLabel("Saving draft");
    try {
      const outcome = await saveLiveDraft({
        title: title.trim(),
        description: description.trim(),
        ...(link.url ? { targetUrl: link.url } : {}),
        clientRequestId,
        ...(draftId ? { projectId: draftId } : {}),
      });
      applyDraftOutcome(outcome, null, null);
    } catch {
      setFormError("We could not save that draft. Try again.");
    } finally {
      setBusyLabel(null);
    }
  }

  function validateImageChoice(): boolean {
    if (file) {
      const contentType = claimedContentType(file);
      const claimedError = validateClaimedImage({
        contentType: contentType ?? "application/octet-stream",
        sizeBytes: file.size,
      });
      if (claimedError || !contentType) {
        setFileError(claimedError ?? "Choose a PNG, JPEG, or WebP image.");
        return false;
      }
      setFileError(undefined);
      return true;
    }
    if (attached) {
      setFileError(undefined);
      return true;
    }
    setFileError("Choose an image file first.");
    return false;
  }

  async function onPublishImage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);
    setDraftSaved(false);
    if (!validateTitle() || !validateImageChoice()) {
      return;
    }
    const link = normalizedLinkIfValid();
    if (!link.ok) {
      return;
    }
    setBusyLabel("Publishing project");
    try {
      let activeStagingKey: string | undefined;
      if (file) {
        setBusyLabel(null);
        const ensured = await ensureStaging();
        if (!ensured) {
          return;
        }
        activeStagingKey = ensured;
        setBusyLabel("Publishing project");
      }
      const outcome = await publishImageProject({
        title: title.trim(),
        description: description.trim(),
        ...(link.url ? { targetUrl: link.url } : {}),
        clientRequestId,
        ...(draftId ? { projectId: draftId } : {}),
        ...(activeStagingKey ? { stagingKey: activeStagingKey } : {}),
        ...(attached && !activeStagingKey ? { expectedImageKey: attached.storageKey } : {}),
        ...(attached && activeStagingKey ? { expectedImageKey: attached.storageKey } : {}),
        ...(file ? { fileName: file.name } : {}),
      });
      applyPublishOutcome(outcome);
    } catch {
      setFormError("We could not publish that project. Try again.");
    } finally {
      setBusyLabel(null);
    }
  }

  async function onSaveImageDraft() {
    setFormError(undefined);
    if (!validateTitle()) {
      return;
    }
    const link = normalizedLinkIfValid();
    if (!link.ok) {
      return;
    }
    if (file && !validateImageChoice()) {
      return;
    }
    setBusyLabel("Saving draft");
    let usedStagingKey: string | null = null;
    try {
      if (file) {
        setBusyLabel(null);
        const ensured = await ensureStaging();
        if (!ensured) {
          return;
        }
        usedStagingKey = ensured;
        setBusyLabel("Saving draft");
      }
      const outcome = await saveImageDraft({
        title: title.trim(),
        description: description.trim(),
        ...(link.url ? { targetUrl: link.url } : {}),
        clientRequestId,
        ...(draftId ? { projectId: draftId } : {}),
        ...(usedStagingKey ? { stagingKey: usedStagingKey } : {}),
        ...(attached && !usedStagingKey ? { expectedImageKey: attached.storageKey } : {}),
        ...(attached && usedStagingKey ? { expectedImageKey: attached.storageKey } : {}),
        ...(file ? { fileName: file.name } : {}),
      });
      applyDraftOutcome(outcome, file, usedStagingKey);
    } catch {
      setFormError("We could not save that draft. Try again.");
    } finally {
      setBusyLabel(null);
    }
  }

  function onTargetUrlChange(value: string) {
    setTargetUrl(value);
    setUrlError(undefined);
    if (checkFailedSentence) {
      setCheckFailedSentence(undefined);
    }
    setFramingView(null);
  }

  function onFileChosen(chosen: File | null) {
    setFile(chosen);
    setFileError(undefined);
    setStagingKey(null);
    setDraftSaved(false);
  }

  const attachedPreviewUrl = file ? null : attached?.thumbnailUrl;

  if (result) {
    return (
      <section
        aria-labelledby="project-result-heading"
        className="mt-2 rounded-lg border border-border-soft bg-surface p-6 shadow-card sm:p-8"
      >
        {result.kind === "published" ? (
          <>
            <h1
              id="project-result-heading"
              className="flex flex-wrap items-center gap-3 text-heading-2 font-bold text-ink"
            >
              <span
                aria-hidden="true"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-resolved text-inverse"
              >
                <CheckIcon size={20} strokeWidth={3} />
              </span>
              <span>{result.title} is ready to review</span>
            </h1>
            <div className="mt-4 flex items-center gap-3 rounded-md bg-warm px-4 py-3">
              <p className="min-w-0 flex-1 break-all text-body-small font-medium text-ink">
                {result.publicUrl}
              </p>
              <button
                type="button"
                aria-label="Copy project link"
                onClick={() => void copyPublicLink(result.publicUrl)}
                className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-fig-xs rounded-full border border-border-lilac bg-surface px-fig-md text-body-small font-bold text-ink transition-colors hover:bg-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <CopyIcon size={18} />
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            {copied ? (
              <p role="status" className="mt-3 text-body-small font-bold text-resolved">
                Copied to your clipboard.
              </p>
            ) : null}
            <p className="mt-3 text-body-small font-medium text-ink-soft">
              Anyone with this link can open the preview with no account and see the page or image
              you shared.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={result.publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-14.5 items-center rounded-full bg-brand px-fig-xl text-label-strong text-ink transition-colors hover:bg-brand-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                Live preview
              </Link>
              <Button type="button" variant="secondary" onClick={startFreshAttempt}>
                Create another project
              </Button>
            </div>
          </>
        ) : (
          <>
            <h1 id="project-result-heading" className="text-heading-2 font-bold text-ink">
              This project was already published
            </h1>
            <p className="mt-3 text-body-default font-medium text-ink-soft">
              That retry used the same attempt, so no second project was made. Check your list for
              the project you published.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/projects"
                className="inline-flex h-13.5 items-center rounded-full bg-brand px-fig-xl text-label-strong text-ink transition-colors hover:bg-brand-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                See your projects
              </Link>
              <Button type="button" variant="secondary" onClick={startFreshAttempt}>
                Create another project
              </Button>
            </div>
          </>
        )}
      </section>
    );
  }

  return (
    <div>
      <h1 className="text-heading-1 font-bold text-ink">
        {initialDraft ? "Finish your draft project" : "Create a project"}
      </h1>
      <p className="mt-3 max-w-xl text-body-default font-medium text-ink-soft">
        {initialDraft
          ? "This draft has no public link yet. Fill either side, save your progress as a draft, or publish when one side is ready."
          : "Pick a live preview or an image. You can save a draft at any point, and after publishing you can copy the public link from the result or with Share Link on the public preview."}
      </p>

      <div className="relative mt-8 rounded-lg border border-border-soft bg-surface p-6 shadow-card sm:p-8">
        <button
          ref={discardButtonRef}
          type="button"
          aria-label="Discard project"
          disabled={busy}
          onClick={() => setShowDiscardConfirm(true)}
          className="absolute top-4 right-4 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink transition-colors hover:bg-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:text-ink-muted sm:top-6 sm:right-6"
        >
          <CloseIcon size={20} />
        </button>
        {showDiscardConfirm ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
            onClick={(event) => {
              if (event.target === event.currentTarget && !busy) {
                setShowDiscardConfirm(false);
                discardButtonRef.current?.focus();
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="discard-project-heading"
              aria-describedby="discard-project-copy"
              className="w-full max-w-md rounded-lg border border-border-soft bg-surface p-6 shadow-card sm:p-8"
            >
              <h2 id="discard-project-heading" className="text-heading-3 font-bold text-ink">
                Discard this project?
              </h2>
              <p
                id="discard-project-copy"
                className="mt-3 text-body-small font-medium text-ink-soft"
              >
                {draftId
                  ? "Your saved draft will be permanently deleted, along with everything you entered here. This cannot be undone."
                  : "Everything you entered here will be lost. This cannot be undone."}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  autoFocus
                  disabled={busy}
                  onClick={() => {
                    setShowDiscardConfirm(false);
                    discardButtonRef.current?.focus();
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  loading={busy}
                  loadingLabel="Discarding project"
                  onClick={() => void confirmDiscard()}
                >
                  Discard project
                </Button>
              </div>
            </div>
          </div>
        ) : null}
        {showSideStatuses ? (
          <div className="mt-12 grid gap-3 sm:grid-cols-2" aria-label="Project status">
            <p className="rounded-md bg-warm px-4 py-3 text-body-small font-medium text-ink">
              <span className="font-bold">Live preview:</span> {projectSideStatusWords(liveStatus)}
              {liveStatus === "cannotShow" && framingView?.reasonSentence ? (
                <span className="mt-1 block text-ink-soft">{framingView.reasonSentence}</span>
              ) : null}
            </p>
            <p className="rounded-md bg-warm px-4 py-3 text-body-small font-medium text-ink">
              <span className="font-bold">Image:</span> {projectSideStatusWords(imageStatus)}
            </p>
          </div>
        ) : null}

        {draftSaved ? (
          <p role="status" className="mt-5 text-body-small font-bold text-resolved">
            Draft saved. You can keep editing here or finish it later from My projects.
          </p>
        ) : null}

        <div
          role="group"
          aria-label="Project surface"
          className="mt-6 inline-flex rounded-full border border-border-soft bg-surface p-1 shadow-sm"
        >
          <button
            type="button"
            aria-pressed={mode === "live"}
            disabled={busy}
            onClick={() => setMode("live")}
            className={
              "inline-flex min-h-11 cursor-pointer items-center rounded-full px-5 text-body-small font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed " +
              (mode === "live" ? "bg-brand text-ink" : "text-ink hover:bg-warm")
            }
          >
            Live preview
          </button>
          <button
            type="button"
            aria-pressed={mode === "image"}
            disabled={busy}
            onClick={() => setMode("image")}
            className={
              "inline-flex min-h-11 cursor-pointer items-center rounded-full px-5 text-body-small font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed " +
              (mode === "image" ? "bg-brand text-ink" : "text-ink hover:bg-warm")
            }
          >
            Image
          </button>
        </div>

        {mode === "live" ? (
          <form onSubmit={onPublishLive} noValidate className="mt-6">
            <Input
              label="Project title"
              type="text"
              autoComplete="off"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setTitleError(undefined);
              }}
              error={titleError}
              onClear={() => {
                setTitle("");
                setTitleError(undefined);
              }}
              hint="Every project needs a title, even a draft. Up to 120 characters."
              variant="comment"
              disabled={busy}
            />
            <div className="mt-5">
              <Input
                label="Description (optional)"
                type="text"
                autoComplete="off"
                maxLength={500}
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  setDescriptionError(undefined);
                }}
                error={descriptionError}
                onClear={() => {
                  setDescription("");
                  setDescriptionError(undefined);
                }}
                hint="Shown under the title on the preview page."
                variant="comment"
                disabled={busy}
              />
            </div>
            <h2 className="mt-6 text-heading-3 font-bold text-ink">Live preview</h2>
            <p className="mt-2 max-w-xl text-body-small font-medium text-ink-soft">
              Paste the page address. We check whether it can be shown in a frame here.
            </p>
            {busyLabel === "Checking your project" ? (
              <p role="status" className="mt-3 text-body-small font-bold text-ink">
                Checking your project…
              </p>
            ) : null}
            <div className="mt-5">
              <Input
                label="Live page address"
                type="text"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="yourproject.com/page"
                value={targetUrl}
                onChange={(event) => onTargetUrlChange(event.target.value)}
                error={urlError}
                onClear={() => onTargetUrlChange("")}
                hint="We add https when you leave the scheme off."
                disabled={busy}
              />
            </div>
            {checkFailedSentence ? (
              <div className="mt-5 rounded-md bg-warm px-4 py-3">
                <p role="alert" className="text-body-small font-bold text-error">
                  {checkFailedSentence}
                </p>
                <p className="mt-1 text-body-small font-medium text-ink-soft">
                  Try uploading an image instead of a live preview, or save this project as a draft
                  and finish it later.
                </p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setMode("image")}
                  >
                    Switch to Image tab
                  </Button>
                </div>
              </div>
            ) : null}
            {formError ? (
              <p role="alert" className="mt-5 text-body-small font-bold text-error">
                {formError}
              </p>
            ) : null}
            <div className="mt-7 flex flex-wrap gap-3">
              <Button
                type="submit"
                loading={busy}
                loadingLabel={busyLabel ?? "Publishing project"}
                className="w-full sm:w-auto"
              >
                Publish project
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => void onSaveLiveDraft()}
              >
                Save as draft
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={onPublishImage} noValidate className="mt-6">
            <Input
              label="Project title"
              type="text"
              autoComplete="off"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setTitleError(undefined);
              }}
              error={titleError}
              onClear={() => {
                setTitle("");
                setTitleError(undefined);
              }}
              hint="Every project needs a title, even a draft. Up to 120 characters."
              variant="comment"
              disabled={busy}
            />
            <div className="mt-5">
              <Input
                label="Description (optional)"
                type="text"
                autoComplete="off"
                maxLength={500}
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  setDescriptionError(undefined);
                }}
                error={descriptionError}
                onClear={() => {
                  setDescription("");
                  setDescriptionError(undefined);
                }}
                hint="Shown under the title on the preview page."
                variant="comment"
                disabled={busy}
              />
            </div>
            <h2 className="mt-6 text-heading-3 font-bold text-ink">Image</h2>
            <p className="mt-2 max-w-xl text-body-small font-medium text-ink-soft">
              Upload the image people will review. The website link is optional and only helps
              people visit the site.
            </p>
            <div className="mt-5 flex flex-col gap-5">
              <div>
                <label
                  htmlFor="project-image-file"
                  className="mb-fig-xs block text-label-strong text-ink"
                >
                  Image file
                </label>
                <input
                  key={fileInputKey}
                  id="project-image-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={busy}
                  aria-invalid={Boolean(fileError)}
                  aria-describedby={
                    fileError ? "project-image-file-error" : "project-image-file-hint"
                  }
                  onChange={(event) => onFileChosen(event.target.files?.[0] ?? null)}
                  className="w-full rounded-full border-2 border-border-lilac bg-surface px-5 py-3 text-body-small font-medium text-ink outline-none file:mr-4 file:cursor-pointer file:rounded-full file:border-0 file:bg-brand file:px-4 file:py-2 file:text-body-small file:font-bold file:text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:bg-warm"
                />
                <p id="project-image-file-hint" className="mt-fig-xs text-caption text-ink-muted">
                  PNG, JPEG, or WebP, up to 10 MB.
                </p>
                {fileError ? (
                  <p
                    id="project-image-file-error"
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
                ) : attached ? (
                  <div className="mt-3 flex items-center gap-3">
                    {attachedPreviewUrl ? (
                      // A local file or signed address preview needs a plain image element here.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={attachedPreviewUrl}
                        alt=""
                        aria-hidden="true"
                        className="h-14 w-20 shrink-0 rounded-md object-cover"
                      />
                    ) : null}
                    <p role="status" className="text-body-small font-bold text-ink">
                      Attached: {attached.fileName} · {friendlySize(attached.sizeBytes)}
                      {attached.width > 0 && attached.height > 0
                        ? ` · ${attached.width} by ${attached.height}`
                        : ""}
                    </p>
                  </div>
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
                label="Website link (optional)"
                type="text"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="yourproject.com"
                value={targetUrl}
                onChange={(event) => onTargetUrlChange(event.target.value)}
                error={urlError}
                onClear={() => onTargetUrlChange("")}
                hint="People can visit this address from the preview. It will not be shown as a live preview."
                disabled={busy}
              />
            </div>
            {formError ? (
              <p role="alert" className="mt-5 text-body-small font-bold text-error">
                {formError}
              </p>
            ) : null}
            <div className="mt-7 flex flex-wrap gap-3">
              <Button
                type="submit"
                loading={busy}
                loadingLabel={busyLabel ?? "Publishing project"}
                className="w-full sm:w-auto"
              >
                {file ? "Upload and publish project" : "Publish project"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => void onSaveImageDraft()}
              >
                Save as draft
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
