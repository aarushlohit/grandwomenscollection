"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { ImagePlus, Loader2, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { DEFAULT_STOREFRONT_CONFIG } from "@/lib/storefront-defaults";
import { FESTIVAL_OPTIONS, getActiveFestival } from "@/lib/festivals";
import type { FestivalMode } from "@/lib/festivals";
import type { StorefrontCard, StorefrontCollection, StorefrontConfig } from "@/types";

async function uploadSingleToCloudinary(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("images", file);
  const res = await fetch("/api/admin/upload", { method: "POST", body: formData });
  const data = (await res.json()) as { urls?: string[]; error?: string };
  if (!res.ok || !data.urls?.[0]) {
    throw new Error(data.error ?? "Upload failed.");
  }
  return data.urls[0];
}

export function StorefrontEditor({
  onFeedback,
}: {
  onFeedback: (type: "success" | "error", text: string) => void;
}) {
  const [config, setConfig] = useState<StorefrontConfig>(DEFAULT_STOREFRONT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/admin/storefront", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { storefront?: StorefrontConfig };
        if (!cancelled && data.storefront) setConfig(data.storefront);
      } catch {
        // Keep defaults on transient failure.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveAll() {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/storefront", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const data = (await res.json()) as { storefront?: StorefrontConfig; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not save storefront settings.");
      if (data.storefront) setConfig(data.storefront);
      onFeedback("success", "Storefront placeholders, banners, and collections saved live.");
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpload(
    slot: string,
    event: ChangeEvent<HTMLInputElement>,
    onUrl: (url: string) => void,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploadingSlot(slot);
    try {
      const url = await uploadSingleToCloudinary(file);
      onUrl(url);
      onFeedback("success", "Image uploaded to Cloudinary. Click Save Changes to publish.");
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploadingSlot(null);
    }
  }

  function updateCardList(
    key: "houseCollections" | "legacyCategories" | "occasions",
    index: number,
    patch: Partial<StorefrontCard>,
  ) {
    setConfig((prev) => ({
      ...prev,
      [key]: prev[key].map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function updateCollection(index: number, patch: Partial<StorefrontCollection>) {
    setConfig((prev) => ({
      ...prev,
      collections: prev.collections.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function addCollection() {
    const id = `col-${Date.now().toString(36)}`;
    setConfig((prev) => ({
      ...prev,
      collections: [
        ...prev.collections,
        { id, slug: `collection-${prev.collections.length + 1}`, title: "New Collection", season: String(new Date().getFullYear()), description: "", image: "" },
      ],
    }));
  }

  function removeCollection(index: number) {
    setConfig((prev) => ({
      ...prev,
      collections: prev.collections.filter((_, i) => i !== index),
    }));
  }

  if (loading) {
    return <div className="rounded-xl border border-[#1f1a15]/10 bg-white p-8 text-sm text-[#6b6259]">Loading storefront configuration…</div>;
  }

  const autoDetected = getActiveFestival(new Date(), "auto");
  const effectiveFestival = getActiveFestival(new Date(), config.festivalMode ?? "auto");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-normal sm:text-4xl">Storefront &amp; Placeholders</h1>
          <p className="mt-1 text-sm text-[#6b6259]">
            Manage festival decorations, Cloudinary banners, copy, and collections dynamically.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void saveAll()}
          disabled={saving}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#9a7230] px-5 text-sm font-semibold text-white transition hover:bg-[#825e25] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Changes
        </button>
      </div>

      {/* Automatic Festival Decorations */}
      <SectionBox title="Festival Decorations (Automatic by Date)">
        <div className="grid gap-4 md:grid-cols-2 md:items-end">
          <label className="block">
            <span className="text-xs font-medium text-[#4a423a]">Decoration Mode</span>
            <select
              value={config.festivalMode ?? "auto"}
              onChange={(e) =>
                setConfig((p) => ({ ...p, festivalMode: e.target.value as FestivalMode }))
              }
              className="mt-1 h-11 w-full rounded-lg border border-[#1f1a15]/15 bg-white px-3 text-base outline-none focus:border-[#9a7230] sm:text-sm"
            >
              {FESTIVAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} — {opt.hint}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-start gap-3 rounded-xl border border-[#9a7230]/25 bg-[#faf4e8] px-4 py-3 text-xs text-[#5b441f]">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#9a7230]" />
            <div>
              <p className="font-semibold">
                {effectiveFestival
                  ? `Showing now: ${effectiveFestival.greeting}`
                  : "No festival active right now"}
              </p>
              <p className="mt-0.5 text-[#6b5a3e]">
                {autoDetected
                  ? `Auto-detected for today (IST): ${autoDetected.name} (${autoDetected.dateHint}).`
                  : "Decorations turn on automatically for New Year, Pongal, Holi, Tamil Puthandu, Onam, Navaratri, Deepavali, Christmas, and national days."}
              </p>
            </div>
          </div>
        </div>
      </SectionBox>

      {/* Brand Story */}
      <SectionBox title="Brand Story Section">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Eyebrow" value={config.brandStory.eyebrow} onChange={(v) => setConfig((p) => ({ ...p, brandStory: { ...p.brandStory, eyebrow: v } }))} />
          <Field label="Badge Value (e.g. 100+)" value={config.brandStory.badgeValue} onChange={(v) => setConfig((p) => ({ ...p, brandStory: { ...p.brandStory, badgeValue: v } }))} />
          <Field label="Heading" value={config.brandStory.heading} onChange={(v) => setConfig((p) => ({ ...p, brandStory: { ...p.brandStory, heading: v } }))} />
          <Field label="Italic Emphasis Word" value={config.brandStory.emphasis} onChange={(v) => setConfig((p) => ({ ...p, brandStory: { ...p.brandStory, emphasis: v } }))} />
          <Field label="Badge Label" value={config.brandStory.badgeLabel} onChange={(v) => setConfig((p) => ({ ...p, brandStory: { ...p.brandStory, badgeLabel: v } }))} />
          <ImageUploadField
            label="Brand Story Portrait"
            url={config.brandStory.image}
            busy={uploadingSlot === "brandStory"}
            onChangeUrl={(url) => setConfig((p) => ({ ...p, brandStory: { ...p.brandStory, image: url } }))}
            onUpload={(e) => void handleUpload("brandStory", e, (url) => setConfig((p) => ({ ...p, brandStory: { ...p.brandStory, image: url } })))}
          />
        </div>
        <label className="mt-4 block">
          <span className="text-xs font-medium text-[#4a423a]">Body Copy</span>
          <textarea
            rows={3}
            value={config.brandStory.body}
            onChange={(e) => setConfig((p) => ({ ...p, brandStory: { ...p.brandStory, body: e.target.value } }))}
            className="mt-1 w-full rounded-lg border border-[#1f1a15]/15 px-3 py-2 text-sm outline-none focus:border-[#9a7230]"
          />
        </label>
      </SectionBox>

      {/* Bridal Edit Banner */}
      <SectionBox title="Bridal Edit Banner (also used on /shop header)">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Eyebrow" value={config.bridalEdit.eyebrow} onChange={(v) => setConfig((p) => ({ ...p, bridalEdit: { ...p.bridalEdit, eyebrow: v } }))} />
          <Field label="CTA Button Label" value={config.bridalEdit.ctaLabel} onChange={(v) => setConfig((p) => ({ ...p, bridalEdit: { ...p.bridalEdit, ctaLabel: v } }))} />
          <Field label="Heading" value={config.bridalEdit.heading} onChange={(v) => setConfig((p) => ({ ...p, bridalEdit: { ...p.bridalEdit, heading: v } }))} />
          <Field label="Emphasis" value={config.bridalEdit.emphasis} onChange={(v) => setConfig((p) => ({ ...p, bridalEdit: { ...p.bridalEdit, emphasis: v } }))} />
          <Field label="Link (internal path, e.g. /collections)" value={config.bridalEdit.href} onChange={(v) => setConfig((p) => ({ ...p, bridalEdit: { ...p.bridalEdit, href: v } }))} />
          <ImageUploadField
            label="Banner Image"
            url={config.bridalEdit.image}
            busy={uploadingSlot === "bridalEdit"}
            onChangeUrl={(url) => setConfig((p) => ({ ...p, bridalEdit: { ...p.bridalEdit, image: url } }))}
            onUpload={(e) => void handleUpload("bridalEdit", e, (url) => setConfig((p) => ({ ...p, bridalEdit: { ...p.bridalEdit, image: url } })))}
          />
        </div>
      </SectionBox>

      {/* Dynamic Collections */}
      <SectionBox
        title={`Collections (${config.collections.length})`}
        action={
          <button
            type="button"
            onClick={addCollection}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1f1a15]/15 px-3 text-xs font-medium hover:bg-[#f8f6f2]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Collection
          </button>
        }
      >
        {config.collections.length === 0 ? (
          <p className="text-sm text-[#6b6259]">No collections configured. /collections shows an empty state until you add one here.</p>
        ) : (
          <div className="space-y-4">
            {config.collections.map((col, idx) => (
              <div key={col.id} className="rounded-lg border border-[#1f1a15]/10 bg-[#faf8f4] p-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Title" value={col.title} onChange={(v) => updateCollection(idx, { title: v })} />
                  <Field label="Slug (lowercase-hyphens)" value={col.slug} onChange={(v) => updateCollection(idx, { slug: v.toLowerCase().replace(/[^a-z0-9-]/g, "-") })} />
                  <Field label="Season" value={col.season} onChange={(v) => updateCollection(idx, { season: v })} />
                  <ImageUploadField
                    label="Cover Image"
                    url={col.image}
                    busy={uploadingSlot === `col-${idx}`}
                    onChangeUrl={(url) => updateCollection(idx, { image: url })}
                    onUpload={(e) => void handleUpload(`col-${idx}`, e, (url) => updateCollection(idx, { image: url }))}
                  />
                </div>
                <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <input
                    value={col.description}
                    onChange={(e) => updateCollection(idx, { description: e.target.value })}
                    placeholder="Short description"
                    className="h-11 flex-1 rounded-lg border border-[#1f1a15]/15 bg-white px-3 text-base outline-none focus:border-[#9a7230] sm:h-10 sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => removeCollection(idx)}
                    className="inline-flex h-10 items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-medium text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionBox>

      {/* House Collection Cards */}
      <CardListEditor
        title="House Collections Cards (Homepage)"
        items={config.houseCollections}
        slotPrefix="hc"
        uploadingSlot={uploadingSlot}
        onUpdate={(idx, patch) => updateCardList("houseCollections", idx, patch)}
        onUpload={handleUpload}
      />

      <CardListEditor
        title="Curated Category Cards (Homepage)"
        items={config.legacyCategories}
        slotPrefix="lg"
        uploadingSlot={uploadingSlot}
        onUpdate={(idx, patch) => updateCardList("legacyCategories", idx, patch)}
        onUpload={handleUpload}
      />

      <CardListEditor
        title="Occasion Directory Cards (Homepage)"
        items={config.occasions}
        slotPrefix="oc"
        uploadingSlot={uploadingSlot}
        onUpdate={(idx, patch) => updateCardList("occasions", idx, patch)}
        onUpload={handleUpload}
      />

      <SectionBox title="Craftsmanship Cards (Homepage)">
        <div className="grid gap-4">
          {config.craftItems.map((item, idx) => (
            <div key={item.id} className="grid gap-3 rounded-lg border border-[#1f1a15]/10 bg-[#faf8f4] p-4 md:grid-cols-2">
              <Field label="Tag (e.g. 01 · Silk)" value={item.tag} onChange={(v) => setConfig((p) => ({ ...p, craftItems: p.craftItems.map((c, i) => (i === idx ? { ...c, tag: v } : c)) }))} />
              <Field label="Title" value={item.title} onChange={(v) => setConfig((p) => ({ ...p, craftItems: p.craftItems.map((c, i) => (i === idx ? { ...c, title: v } : c)) }))} />
              <Field label="Caption" value={item.copy} onChange={(v) => setConfig((p) => ({ ...p, craftItems: p.craftItems.map((c, i) => (i === idx ? { ...c, copy: v } : c)) }))} />
              <ImageUploadField
                label="Image"
                url={item.image}
                busy={uploadingSlot === `cr-${idx}`}
                onChangeUrl={(url) => setConfig((p) => ({ ...p, craftItems: p.craftItems.map((c, i) => (i === idx ? { ...c, image: url } : c)) }))}
                onUpload={(e) => void handleUpload(`cr-${idx}`, e, (url) => setConfig((p) => ({ ...p, craftItems: p.craftItems.map((c, i) => (i === idx ? { ...c, image: url } : c)) })))}
              />
            </div>
          ))}
        </div>
      </SectionBox>

      <div className="sticky bottom-[72px] z-20 flex justify-end pt-1 lg:static">
        <button
          type="button"
          onClick={() => void saveAll()}
          disabled={saving}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#9a7230] px-6 text-sm font-semibold text-white shadow-lg transition hover:bg-[#825e25] disabled:opacity-60 lg:w-auto lg:shadow-sm"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? "Saving…" : "Save All Storefront Changes"}
        </button>
      </div>
    </div>
  );
}

function CardListEditor({
  title,
  items,
  slotPrefix,
  uploadingSlot,
  onUpdate,
  onUpload,
}: {
  title: string;
  items: StorefrontCard[];
  slotPrefix: string;
  uploadingSlot: string | null;
  onUpdate: (index: number, patch: Partial<StorefrontCard>) => void;
  onUpload: (slot: string, e: ChangeEvent<HTMLInputElement>, onUrl: (url: string) => void) => void;
}) {
  return (
    <SectionBox title={title}>
      <div className="grid gap-4">
        {items.map((item, idx) => (
          <div key={item.id} className="grid gap-3 rounded-lg border border-[#1f1a15]/10 bg-[#faf8f4] p-4 md:grid-cols-2">
            <Field label="Title" value={item.title} onChange={(v) => onUpdate(idx, { title: v })} />
            <Field label="Eyebrow Note" value={item.note} onChange={(v) => onUpdate(idx, { note: v })} />
            <Field label="Link (internal path)" value={item.href} onChange={(v) => onUpdate(idx, { href: v })} />
            <ImageUploadField
              label="Image"
              url={item.image}
              busy={uploadingSlot === `${slotPrefix}-${idx}`}
              onChangeUrl={(url) => onUpdate(idx, { image: url })}
              onUpload={(e) => onUpload(`${slotPrefix}-${idx}`, e, (url) => onUpdate(idx, { image: url }))}
            />
          </div>
        ))}
      </div>
    </SectionBox>
  );
}

function SectionBox({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-[#1f1a15]/10 bg-white p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium text-[#1f1a15]">{title}</h2>
        {action}
      </div>
      {children}
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-[#4a423a]">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 h-11 w-full rounded-lg border border-[#1f1a15]/15 bg-white px-3 text-base outline-none focus:border-[#9a7230] sm:h-10 sm:text-sm"
      />
    </label>
  );
}

function ImageUploadField({
  label,
  url,
  busy,
  onChangeUrl,
  onUpload,
}: {
  label: string;
  url: string;
  busy: boolean;
  onChangeUrl: (url: string) => void;
  onUpload: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className="block">
      <span className="text-xs font-medium text-[#4a423a]">{label}</span>
      <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          value={url}
          onChange={(e) => onChangeUrl(e.target.value)}
          placeholder="Leave blank for placeholder or upload →"
          className="h-11 min-w-0 flex-1 rounded-lg border border-[#1f1a15]/15 bg-white px-3 text-base outline-none focus:border-[#9a7230] sm:h-10 sm:text-sm"
        />
        <label className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#1f1a15]/15 bg-[#f4efe6] px-3 text-xs font-medium text-[#7d5b22] hover:bg-[#eadfcd] sm:h-10">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
          {busy ? "Uploading" : "Upload"}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={busy} onChange={onUpload} />
        </label>
      </div>
    </div>
  );
}
