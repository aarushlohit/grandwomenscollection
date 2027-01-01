"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { useCatalog } from "@/components/catalog-provider";
import { DEFAULT_STOREFRONT_CONFIG } from "@/lib/storefront-defaults";
import type { Category, Product, StorefrontCollection, StorefrontConfig } from "@/types";

export type InlineEditorModal =
  | {
      kind: "image";
      label: string;
      currentUrl: string;
      onApply: (url: string) => void;
    }
  | {
      kind: "text";
      label: string;
      value: string;
      multiline?: boolean;
      maxLength?: number;
      onApply: (value: string) => void;
    }
  | {
      kind: "collection";
      existing?: StorefrontCollection;
      index?: number;
    }
  | {
      kind: "category";
      existing?: Category;
    }
  | {
      kind: "saree";
      existing?: Product;
      defaultCategorySlug?: string;
      defaultCollectionSlug?: string;
    }
  | {
      kind: "festival";
    }
  | null;

interface InlineEditContextValue {
  isAdmin: boolean;
  editing: boolean;
  setEditing: (next: boolean) => void;
  storefront: StorefrontConfig;
  dirty: boolean;
  saving: boolean;
  toast: { type: "success" | "error"; text: string } | null;
  dismissToast: () => void;
  showToast: (type: "success" | "error", text: string) => void;
  updateDraft: (updater: (prev: StorefrontConfig) => StorefrontConfig) => void;
  saveDraft: (overrideConfig?: StorefrontConfig) => Promise<boolean>;
  discardDraft: () => void;
  activeModal: InlineEditorModal;
  openModal: (modal: Exclude<InlineEditorModal, null>) => void;
  closeModal: () => void;
}

const InlineEditContext = createContext<InlineEditContextValue>({
  isAdmin: false,
  editing: false,
  setEditing: () => {},
  storefront: DEFAULT_STOREFRONT_CONFIG,
  dirty: false,
  saving: false,
  toast: null,
  dismissToast: () => {},
  showToast: () => {},
  updateDraft: () => {},
  saveDraft: async () => false,
  discardDraft: () => {},
  activeModal: null,
  openModal: () => {},
  closeModal: () => {},
});

function hasAdminHintCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((entry) => entry.trim().startsWith("gwc_admin_ui=1"));
}

export function InlineEditProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { storefront: liveStorefront, refresh } = useCatalog();
  const [isAdmin, setIsAdmin] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<StorefrontConfig | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [activeModal, setActiveModal] = useState<InlineEditorModal>(null);

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setToast({ type, text });
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Only check /api/admin/auth if the non-secret UI hint cookie is present.
  // Normal logged-out shoppers incur zero extra network requests.
  useEffect(() => {
    if (pathname.startsWith("/admin")) return;
    if (!hasAdminHintCookie()) {
      setIsAdmin(false);
      setEditing(false);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/admin/auth", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { authenticated?: boolean };
        if (!cancelled) {
          const ok = Boolean(data.authenticated);
          setIsAdmin(ok);
          if (ok) {
            setEditing(true);
          } else {
            setEditing(false);
          }
        }
      } catch {
        if (!cancelled) {
          setIsAdmin(false);
          setEditing(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  // Keep draft synced with latest Firestore storefront whenever there are no unsaved edits.
  useEffect(() => {
    if (!dirty) {
      setDraft(liveStorefront);
    }
  }, [liveStorefront, dirty]);

  // Warn owner before leaving the page with unsaved live edits.
  useEffect(() => {
    if (!dirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);

  const updateDraft = useCallback(
    (updater: (prev: StorefrontConfig) => StorefrontConfig) => {
      setDraft((prev) => {
        const base = prev ?? liveStorefront;
        return updater(base);
      });
      setDirty(true);
    },
    [liveStorefront],
  );

  const saveDraft = useCallback(
    async (overrideConfig?: StorefrontConfig): Promise<boolean> => {
      const payload = overrideConfig ?? draft ?? liveStorefront;
      setSaving(true);
      try {
        const res = await fetch("/api/admin/storefront", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (res.status === 401) {
          setIsAdmin(false);
          setEditing(false);
          showToast("error", "Your admin session expired. Please sign in again.");
          return false;
        }
        const data = (await res.json()) as { storefront?: StorefrontConfig; error?: string };
        if (!res.ok || !data.storefront) {
          showToast("error", data.error ?? "Could not save changes. Please try again.");
          return false;
        }
        setDraft(data.storefront);
        setDirty(false);
        await refresh();
        showToast("success", "Saved! Customers can see your changes now.");
        return true;
      } catch {
        showToast("error", "Network error while saving. Your draft is still safe.");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [draft, liveStorefront, refresh, showToast],
  );

  const discardDraft = useCallback(() => {
    setDraft(liveStorefront);
    setDirty(false);
    showToast("success", "Unsaved edits discarded.");
  }, [liveStorefront, showToast]);

  const effectiveStorefront = useMemo(
    () => (isAdmin && draft ? draft : liveStorefront),
    [isAdmin, draft, liveStorefront],
  );

  const activeEditing = isAdmin && editing && !pathname.startsWith("/admin");

  return (
    <InlineEditContext.Provider
      value={{
        isAdmin,
        editing: activeEditing,
        setEditing,
        storefront: effectiveStorefront,
        dirty,
        saving,
        toast,
        dismissToast,
        showToast,
        updateDraft,
        saveDraft,
        discardDraft,
        activeModal,
        openModal: setActiveModal,
        closeModal: () => setActiveModal(null),
      }}
    >
      {children}
    </InlineEditContext.Provider>
  );
}

export function useInlineEdit(): InlineEditContextValue {
  return useContext(InlineEditContext);
}
