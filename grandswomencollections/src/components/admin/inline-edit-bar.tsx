"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  FolderPlus,
  ImagePlus,
  LayoutDashboard,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useInlineEdit } from "@/components/admin/inline-edit-provider";
import { useCatalog } from "@/components/catalog-provider";
import { FESTIVAL_OPTIONS, getActiveFestival, type FestivalMode } from "@/lib/festivals";
import type { ProductImage, StorefrontCollection } from "@/types";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function uploadImagesWithProgress(
  files: File[],
  onProgress: (percent: number) => void,
): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/upload");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText) as { urls?: string[]; error?: string };
        if (xhr.status >= 200 && xhr.status < 300 && Array.isArray(data.urls)) {
          resolve(data.urls);
        } else {
          reject(new Error(data.error ?? "Upload failed. Please try again."));
        }
      } catch {
        reject(new Error("Upload failed. Please try again."));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload."));
    const formData = new FormData();
    for (const file of files) formData.append("images", file);
    xhr.send(formData);
  });
}

function validateFileList(files: File[]): string | null {
  for (const file of files) {
    if (!ALLOWED_TYPES.includes(file.type)) {
      return `"${file.name}" is not supported. Use JPG, PNG, or WebP.`;
    }
    if (file.size <= 0) return `"${file.name}" is empty.`;
    if (file.size > MAX_IMAGE_BYTES) return `"${file.name}" is larger than 10 MB.`;
  }
  return null;
}

export function InlineEditBar() {
  const pathname = usePathname();
  const {
    isAdmin,
    editing,
    setEditing,
    dirty,
    saving,
    toast,
    dismissToast,
    saveDraft,
    discardDraft,
    activeModal,
    openModal,
    closeModal,
  } = useInlineEdit();

  if (!isAdmin || pathname.startsWith("/admin")) return null;

  return (
    <>
      {/* Feedback Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed left-1/2 top-24 z-[70] flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium shadow-xl backdrop-blur-md sm:text-sm ${
            toast.type === "success"
              ? "border-emerald-300 bg-emerald-50/95 text-emerald-900"
              : "border-red-300 bg-red-50/95 text-red-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss message"
            className="rounded-full p-1 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Floating Owner Studio Bar */}
      <div className="fixed bottom-[76px] left-1/2 z-[55] w-[calc(100vw-1.5rem)] max-w-[660px] -translate-x-1/2 sm:bottom-6">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-full border border-[#e5c27a]/55 bg-[#1b140e]/95 px-2.5 py-2 text-[#f7f4ed] shadow-[0_18px_45px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:justify-center sm:gap-2 sm:px-3">
          <button
            type="button"
            onClick={() => setEditing(!editing)}
            className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-[10px] font-semibold uppercase tracking-[0.14em] transition ${
              editing
                ? "bg-[#b98a3d] text-[#171310]"
                : "border border-white/20 bg-white/10 text-white"
            }`}
          >
            {editing ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{editing ? "Edit ON" : "Preview"}</span>
          </button>

          <button
            type="button"
            onClick={() => openModal({ kind: "saree" })}
            className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-white hover:bg-white/20"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Saree</span>
          </button>

          <button
            type="button"
            onClick={() => openModal({ kind: "collection" })}
            className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-white hover:bg-white/20"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Collection</span>
          </button>

          <button
            type="button"
            onClick={() => openModal({ kind: "festival" })}
            className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#fce9b5] hover:bg-white/20"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Festival</span>
          </button>

          {dirty && (
            <>
              <button
                type="button"
                onClick={discardDraft}
                title="Discard unsaved changes"
                aria-label="Discard unsaved changes"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/20 text-white/80 hover:bg-white/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveDraft()}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white shadow-md hover:bg-emerald-500 disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>{saving ? "Saving…" : "Save"}</span>
              </button>
            </>
          )}

          <Link
            href="/admin"
            className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-white/15 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/85 hover:bg-white/15"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Admin</span>
          </Link>
        </div>
      </div>

      {/* Active Modal Sheet */}
      {activeModal?.kind === "image" && (
        <ImagePickerSheet
          label={activeModal.label}
          currentUrl={activeModal.currentUrl}
          onApply={activeModal.onApply}
          onClose={closeModal}
        />
      )}
      {activeModal?.kind === "text" && (
        <TextEditorSheet
          label={activeModal.label}
          initialValue={activeModal.value}
          multiline={activeModal.multiline}
          maxLength={activeModal.maxLength}
          onApply={activeModal.onApply}
          onClose={closeModal}
        />
      )}
      {activeModal?.kind === "collection" && (
        <CollectionSheet
          existing={activeModal.existing}
          index={activeModal.index}
          onClose={closeModal}
        />
      )}
      {activeModal?.kind === "category" && (
        <CategorySheet existing={activeModal.existing} onClose={closeModal} />
      )}
      {activeModal?.kind === "saree" && (
        <SareeQuickSheet
          existing={activeModal.existing}
          defaultCategorySlug={activeModal.defaultCategorySlug}
          defaultCollectionSlug={activeModal.defaultCollectionSlug}
          onClose={closeModal}
        />
      )}
      {activeModal?.kind === "festival" && <FestivalSheet onClose={closeModal} />}
    </>
  );
}

function SheetShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[#fbf8f2] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#1f1a15] shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[#1f1a15]/10 pb-3.5">
          <div>
            <h2 className="font-serif text-2xl font-normal">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#6b6259]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#574f47] hover:bg-black/5"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}

function ImagePickerSheet({
  label,
  currentUrl,
  onApply,
  onClose,
}: {
  label: string;
  currentUrl: string;
  onApply: (url: string) => void;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState(currentUrl);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const { showToast } = useInlineEdit();

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const validationError = validateFileList([file]);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError("");
    setUploading(true);
    setProgress(8);
    try {
      const [uploaded] = await uploadImagesWithProgress([file], setProgress);
      if (uploaded) {
        setPreviewUrl(uploaded);
        setProgress(100);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  function apply() {
    onApply(previewUrl);
    showToast("success", "Photo updated in preview — tap Save when ready.");
    onClose();
  }

  return (
    <SheetShell title={label} subtitle="Choose a photo from your phone or computer." onClose={onClose}>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => void handleFileChange(e)}
      />

      {previewUrl ? (
        <div className="relative mb-4 aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#e8e1d5]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewUrl} alt={label} className="h-full w-full object-cover" />
        </div>
      ) : (
        <div className="mb-4 flex aspect-[4/3] w-full items-center justify-center rounded-2xl border-2 border-dashed border-[#1f1a15]/15 bg-white text-sm text-[#716b63]">
          No photo selected yet
        </div>
      )}

      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#9a7230] px-4 text-sm font-semibold text-white transition hover:bg-[#825e25] disabled:opacity-60"
      >
        {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
        <span>{uploading ? `Uploading… ${progress}%` : previewUrl ? "Replace Photo" : "Choose Photo"}</span>
      </button>

      {uploading && (
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e8e1d5]">
          <div className="h-full bg-[#9a7230] transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}

      {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

      <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#1f1a15]/10 pt-4">
        {previewUrl ? (
          <button
            type="button"
            onClick={() => setPreviewUrl("")}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-red-200 px-3.5 text-xs font-medium text-red-700"
          >
            <Trash2 className="h-3.5 w-3.5" /> Remove
          </button>
        ) : (
          <div />
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-[#1f1a15]/15 px-4 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={apply}
            className="min-h-11 rounded-xl bg-[#1f1a15] px-5 text-xs font-semibold text-white disabled:opacity-50"
          >
            Done
          </button>
        </div>
      </div>
    </SheetShell>
  );
}

function TextEditorSheet({
  label,
  initialValue,
  multiline,
  maxLength = 300,
  onApply,
  onClose,
}: {
  label: string;
  initialValue: string;
  multiline?: boolean;
  maxLength?: number;
  onApply: (next: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(initialValue);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onApply(value.trim());
    onClose();
  }

  return (
    <SheetShell title={`Edit ${label}`} subtitle="Tap Save in the bottom bar once you're happy." onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {multiline ? (
          <textarea
            rows={4}
            maxLength={maxLength}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoFocus
            className="w-full rounded-xl border border-[#1f1a15]/20 bg-white px-4 py-3 text-base outline-none focus:border-[#9a7230]"
          />
        ) : (
          <input
            type="text"
            maxLength={maxLength}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoFocus
            className="h-12 w-full rounded-xl border border-[#1f1a15]/20 bg-white px-4 text-base outline-none focus:border-[#9a7230]"
          />
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-[#1f1a15]/15 px-4 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-11 rounded-xl bg-[#1f1a15] px-5 text-xs font-semibold text-white"
          >
            Apply Text
          </button>
        </div>
      </form>
    </SheetShell>
  );
}

function CollectionSheet({
  existing,
  index,
  onClose,
}: {
  existing?: StorefrontCollection;
  index?: number;
  onClose: () => void;
}) {
  const { storefront, saveDraft, showToast } = useInlineEdit();
  const [title, setTitle] = useState(existing?.title ?? "");
  const [season, setSeason] = useState(existing?.season ?? String(new Date().getFullYear()));
  const [description, setDescription] = useState(existing?.description ?? "");
  const [image, setImage] = useState(existing?.image ?? "");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const msg = validateFileList([file]);
    if (msg) {
      setError(msg);
      return;
    }
    setError("");
    setUploading(true);
    try {
      const [url] = await uploadImagesWithProgress([file], () => {});
      if (url) setImage(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setError("Please enter a collection name.");
      return;
    }
    setSaving(true);
    setError("");
    const baseSlug = existing?.slug || toSlug(cleanTitle) || `collection-${Date.now().toString(36)}`;
    const nextItem: StorefrontCollection = {
      id: existing?.id ?? `col-${Date.now().toString(36)}`,
      slug: baseSlug,
      title: cleanTitle,
      season: season.trim(),
      description: description.trim(),
      image,
    };

    const nextCollections =
      existing && typeof index === "number"
        ? storefront.collections.map((c, i) => (i === index ? nextItem : c))
        : existing
          ? storefront.collections.map((c) => (c.id === existing.id ? nextItem : c))
          : [...storefront.collections, nextItem];

    const ok = await saveDraft({ ...storefront, collections: nextCollections });
    setSaving(false);
    if (ok) {
      showToast("success", existing ? `Updated "${cleanTitle}".` : `Created "${cleanTitle}" live!`);
      onClose();
    }
  }

  async function handleDelete() {
    if (!existing) return;
    if (!window.confirm(`Delete collection "${existing.title}"?`)) return;
    setSaving(true);
    const nextCollections = storefront.collections.filter((c) => c.id !== existing.id);
    const ok = await saveDraft({ ...storefront, collections: nextCollections });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <SheetShell
      title={existing ? "Edit Collection" : "New Collection"}
      subtitle="Published directly on /collections."
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void handlePhoto(e)} />
        <div className="flex items-center gap-3">
          <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-[#e8e1d5]">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="Collection cover" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#9a7230]/60">
                <ImagePlus className="h-5 w-5" />
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[#1f1a15]/15 bg-white px-4 text-xs font-semibold"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4 text-[#9a7230]" />}
            {uploading ? "Uploading…" : image ? "Change Cover Photo" : "Upload Cover Photo"}
          </button>
        </div>

        <label className="block">
          <span className="text-xs font-medium text-[#4a423a]">Collection Name</span>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Pongal Silk Edit"
            className="mt-1 h-11 w-full rounded-xl border border-[#1f1a15]/20 bg-white px-3.5 text-base outline-none focus:border-[#9a7230]"
          />
        </label>

        <label className="block">
          <span className="text-xs font-medium text-[#4a423a]">Season / Label</span>
          <input
            value={season}
            onChange={(e) => setSeason(e.target.value)}
            placeholder="e.g. Festive 2027"
            className="mt-1 h-11 w-full rounded-xl border border-[#1f1a15]/20 bg-white px-3.5 text-base outline-none focus:border-[#9a7230]"
          />
        </label>

        <label className="block">
          <span className="text-xs font-medium text-[#4a423a]">Short Story / Description</span>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="A sentence describing this collection…"
            className="mt-1 w-full rounded-xl border border-[#1f1a15]/20 bg-white px-3.5 py-2.5 text-base outline-none focus:border-[#9a7230]"
          />
        </label>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

        <div className="flex items-center justify-between gap-2 border-t border-[#1f1a15]/10 pt-4">
          {existing ? (
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={saving}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-red-200 px-3.5 text-xs font-medium text-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          ) : (
            <div />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-[#1f1a15]/15 px-4 text-xs font-medium">
              Cancel
            </button>
            <button type="submit" disabled={saving || uploading} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#9a7230] px-5 text-xs font-semibold text-white disabled:opacity-60">
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {existing ? "Save Collection" : "Create Collection"}
            </button>
          </div>
        </div>
      </form>
    </SheetShell>
  );
}

function CategorySheet({
  existing,
  onClose,
}: {
  existing?: { id: string; title: string; description: string; image: string };
  onClose: () => void;
}) {
  const { refresh } = useCatalog();
  const { showToast } = useInlineEdit();
  const [name, setName] = useState(existing?.title ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [image, setImage] = useState(existing?.image ?? "");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const msg = validateFileList([file]);
    if (msg) {
      setError(msg);
      return;
    }
    setError("");
    setUploading(true);
    try {
      const [url] = await uploadImagesWithProgress([file], () => {});
      if (url) setImage(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const url = existing ? `/api/admin/categories/${existing.id}` : "/api/admin/categories";
      const method = existing ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), description: description.trim(), image }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not save category.");
        return;
      }
      await refresh();
      showToast("success", existing ? "Category updated live!" : "Category added live!");
      onClose();
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!existing || !window.confirm(`Delete category "${existing.title}"?`)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/categories/${existing.id}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not delete category.");
        return;
      }
      await refresh();
      showToast("success", `Deleted "${existing.title}".`);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <SheetShell title={existing ? "Edit Category" : "New Category"} onClose={onClose}>
      <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void handlePhoto(e)} />
        <div className="flex items-center gap-3">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#e8e1d5]">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="Category cover" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#9a7230]/60">
                <ImagePlus className="h-5 w-5" />
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[#1f1a15]/15 bg-white px-4 text-xs font-semibold"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4 text-[#9a7230]" />}
            {uploading ? "Uploading…" : image ? "Change Cover Photo" : "Upload Cover Photo"}
          </button>
        </div>

        <label className="block">
          <span className="text-xs font-medium text-[#4a423a]">Category Name</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Kanchipuram Silk"
            className="mt-1 h-11 w-full rounded-xl border border-[#1f1a15]/20 bg-white px-3.5 text-base outline-none focus:border-[#9a7230]"
          />
        </label>

        <label className="block">
          <span className="text-xs font-medium text-[#4a423a]">Short Line</span>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Handwoven heirloom silk sarees."
            className="mt-1 h-11 w-full rounded-xl border border-[#1f1a15]/20 bg-white px-3.5 text-base outline-none focus:border-[#9a7230]"
          />
        </label>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

        <div className="flex items-center justify-between gap-2 border-t border-[#1f1a15]/10 pt-4">
          {existing ? (
            <button type="button" onClick={() => void handleDelete()} disabled={saving} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-red-200 px-3.5 text-xs font-medium text-red-700">
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          ) : (
            <div />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-[#1f1a15]/15 px-4 text-xs font-medium">
              Cancel
            </button>
            <button type="submit" disabled={saving || uploading} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#9a7230] px-5 text-xs font-semibold text-white disabled:opacity-60">
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save
            </button>
          </div>
        </div>
      </form>
    </SheetShell>
  );
}

function SareeQuickSheet({
  existing,
  defaultCategorySlug,
  defaultCollectionSlug,
  onClose,
}: {
  existing?: {
    id: string;
    title: string;
    category: string;
    collection: string;
    price: number;
    compareAtPrice?: number;
    featured: boolean;
    status?: "published" | "draft";
    images: ProductImage[];
  };
  defaultCategorySlug?: string;
  defaultCollectionSlug?: string;
  onClose: () => void;
}) {
  const { categories, refresh } = useCatalog();
  const { storefront, showToast, openModal } = useInlineEdit();
  const [name, setName] = useState(existing?.title ?? "");
  const [category, setCategory] = useState(
    existing?.category || defaultCategorySlug || categories[0]?.slug || "",
  );
  const [collectionSlug, setCollectionSlug] = useState(
    existing?.collection ?? defaultCollectionSlug ?? "",
  );
  const [price, setPrice] = useState(existing ? String(existing.price) : "");
  const [featured, setFeatured] = useState(Boolean(existing?.featured));
  const [status, setStatus] = useState<"published" | "draft">(
    existing?.status === "draft" ? "draft" : "published",
  );
  const [images, setImages] = useState<ProductImage[]>(existing?.images ?? []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const list = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = "";
    if (!list.length) return;
    const msg = validateFileList(list);
    if (msg) {
      setError(msg);
      return;
    }
    setError("");
    setUploading(true);
    try {
      const urls = await uploadImagesWithProgress(list, () => {});
      setImages((prev) => [...prev, ...urls.map((url) => ({ url, alt: name.trim() || "Saree" }))].slice(0, 12));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!category) {
      setError("Please add a category first.");
      return;
    }
    if (!images.length) {
      setError("Please upload at least one photo.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const url = existing ? `/api/admin/products/${existing.id}` : "/api/admin/products";
      const method = existing ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          category,
          collection: collectionSlug,
          price: Math.round(Number(price)),
          featured,
          status,
          images: images.map((img) => ({ url: img.url, alt: name.trim() || img.alt })),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not save saree.");
        return;
      }
      await refresh();
      showToast("success", existing ? "Saree updated live!" : "New saree published!");
      onClose();
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!existing || !window.confirm(`Delete "${existing.title}"?`)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/products/${existing.id}`, { method: "DELETE" });
      if (!res.ok) {
        setError("Could not delete saree.");
        return;
      }
      await refresh();
      showToast("success", `Deleted "${existing.title}".`);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <SheetShell
      title={existing ? "Edit Saree" : "Add New Saree"}
      subtitle="Upload photos from your phone and publish immediately."
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => void handleFiles(e)} />
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#9a7230]/45 bg-white text-xs font-semibold text-[#7d5b22]"
        >
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
          {uploading ? "Uploading…" : "Add Photos"}
        </button>

        {images.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {images.map((img, idx) => (
              <div key={`${img.url}-${idx}`} className="relative aspect-[3/4] overflow-hidden rounded-lg bg-[#e8e1d5]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt={img.alt} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove photo"
                  className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <label className="block">
          <span className="text-xs font-medium text-[#4a423a]">Saree Name</span>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Royal Kanchipuram Silk" className="mt-1 h-11 w-full rounded-xl border border-[#1f1a15]/20 bg-white px-3.5 text-base outline-none focus:border-[#9a7230]" />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs font-medium text-[#4a423a]">Price (₹)</span>
            <input required type="number" min="1" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="12500" className="mt-1 h-11 w-full rounded-xl border border-[#1f1a15]/20 bg-white px-3.5 text-base outline-none focus:border-[#9a7230]" />
          </label>
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#4a423a]">Category</span>
              <button type="button" onClick={() => openModal({ kind: "category" })} className="text-[11px] font-semibold text-[#9a7230] underline">
                + New
              </button>
            </div>
            <select required value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#1f1a15]/20 bg-white px-3 text-base outline-none focus:border-[#9a7230]">
              <option value="" disabled>Select</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug}>{cat.title}</option>
              ))}
            </select>
          </div>
        </div>

        <label className="block">
          <span className="text-xs font-medium text-[#4a423a]">Collection (Optional)</span>
          <select value={collectionSlug} onChange={(e) => setCollectionSlug(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#1f1a15]/20 bg-white px-3 text-base outline-none focus:border-[#9a7230]">
            <option value="">None</option>
            {storefront.collections.map((col) => (
              <option key={col.id} value={col.slug}>{col.title}</option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setStatus(status === "published" ? "draft" : "published")}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold ${
              status === "published"
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : "border-amber-300 bg-amber-50 text-amber-800"
            }`}
          >
            {status === "published" ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {status === "published" ? "Visible to Buyers" : "Hidden Draft"}
          </button>
          <button
            type="button"
            onClick={() => setFeatured((v) => !v)}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold ${
              featured
                ? "border-[#9a7230] bg-[#faf1df] text-[#825e25]"
                : "border-[#1f1a15]/15 bg-white text-[#574f47]"
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${featured ? "fill-[#9a7230] text-[#9a7230]" : ""}`} />
            {featured ? "Featured" : "Not Featured"}
          </button>
        </div>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

        <div className="flex items-center justify-between gap-2 border-t border-[#1f1a15]/10 pt-4">
          {existing ? (
            <button type="button" onClick={() => void handleDelete()} disabled={saving} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-red-200 px-3.5 text-xs font-medium text-red-700">
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          ) : (
            <div />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-[#1f1a15]/15 px-4 text-xs font-medium">
              Cancel
            </button>
            <button type="submit" disabled={saving || uploading} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#9a7230] px-5 text-xs font-semibold text-white disabled:opacity-60">
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {existing ? "Save Saree" : "Publish Saree"}
            </button>
          </div>
        </div>
      </form>
    </SheetShell>
  );
}

function FestivalSheet({ onClose }: { onClose: () => void }) {
  const { storefront, saveDraft } = useInlineEdit();
  const [selected, setSelected] = useState<FestivalMode>(storefront.festivalMode ?? "auto");
  const [saving, setSaving] = useState(false);
  const auto = getActiveFestival(new Date(), "auto");

  async function applyMode(mode: FestivalMode) {
    setSelected(mode);
    setSaving(true);
    const ok = await saveDraft({ ...storefront, festivalMode: mode });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <SheetShell
      title="Festival Decorations"
      subtitle={auto ? `Today's automatic festival: ${auto.name} (${auto.dateHint})` : "Switch decorations live anytime."}
      onClose={onClose}
    >
      <div className="grid gap-2">
        {FESTIVAL_OPTIONS.map((opt) => {
          const active = selected === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              disabled={saving}
              onClick={() => void applyMode(opt.value)}
              className={`flex min-h-12 items-center justify-between rounded-xl border px-4 py-2.5 text-left transition ${
                active
                  ? "border-[#9a7230] bg-[#faf1df] text-[#5b441f]"
                  : "border-[#1f1a15]/10 bg-white text-[#1f1a15] hover:border-[#9a7230]/40"
              }`}
            >
              <div>
                <p className="text-sm font-medium">{opt.label}</p>
                <p className="text-[11px] text-[#6b6259]">{opt.hint}</p>
              </div>
              {active && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#9a7230]" />}
            </button>
          );
        })}
      </div>
    </SheetShell>
  );
}
