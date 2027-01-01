"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  GripVertical,
  ImagePlus,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Menu,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { StorefrontEditor } from "@/components/admin/storefront-editor";
import { SecurityAlertsPanel } from "@/components/admin/security-alerts-panel";
import { OrdersPanel } from "@/components/admin/orders-panel";
import { EmailDraftsPanel } from "@/components/admin/email-drafts-panel";
import { CustomersCrmPanel } from "@/components/admin/customers-crm-panel";
import { TURNSTILE_SITE_KEY, TurnstileWidget, type TurnstileHandle } from "@/components/site/turnstile-widget";
import type { Category, Product, ProductImage } from "@/types";
import { formatCurrency } from "@/lib/utils";

type ActiveTab = "dashboard" | "orders" | "customers" | "emails" | "sarees" | "categories" | "featured" | "storefront" | "security" | "settings";
type SortOption = "newest" | "oldest" | "price-asc" | "price-desc";
type VisibilityFilter = "all" | "published" | "draft";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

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
    for (const file of files) {
      formData.append("images", file);
    }
    xhr.send(formData);
  });
}

export function SimpleAdminDashboard() {
  const [authChecking, setAuthChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [adminUser, setAdminUser] = useState<{ email: string; role: string } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileRef = useRef<TurnstileHandle>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Search, filter & sort state
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");

  // Add / Edit Saree modal state
  const [sareeModalOpen, setSareeModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [sareeName, setSareeName] = useState("");
  const [sareeCategory, setSareeCategory] = useState("");
  const [sareePrice, setSareePrice] = useState("");
  const [sareeComparePrice, setSareeComparePrice] = useState("");
  const [sareeFeatured, setSareeFeatured] = useState(false);
  const [sareeStatus, setSareeStatus] = useState<"published" | "draft">("published");
  const [sareeImages, setSareeImages] = useState<ProductImage[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [savingSaree, setSavingSaree] = useState(false);
  const [sareeFormError, setSareeFormError] = useState("");
  const multiFileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceFileInputRef = useRef<HTMLInputElement | null>(null);

  // Quick inline toggle loading indicator
  const [updatingProductId, setUpdatingProductId] = useState<string | null>(null);

  // Category modal state
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryFormError, setCategoryFormError] = useState("");
  const [selectCategoryAfterCreate, setSelectCategoryAfterCreate] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: "product"; item: Product }
    | { kind: "category"; item: Category }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  function showSuccess(text: string) {
    setFeedback({ type: "success", text });
  }

  function showError(text: string) {
    setFeedback({ type: "error", text });
  }

  async function checkSession() {
    setAuthChecking(true);
    try {
      const res = await fetch("/api/admin/auth", { cache: "no-store" });
      const data = (await res.json()) as {
        authenticated?: boolean;
        user?: { email: string; role: string };
      };
      setAuthenticated(Boolean(data.authenticated));
      setAdminUser(data.user ?? null);
    } catch {
      setAuthenticated(false);
      setAdminUser(null);
    } finally {
      setAuthChecking(false);
    }
  }

  async function loadCatalog() {
    setLoadingData(true);
    try {
      const [prodRes, catRes] = await Promise.all([
        fetch("/api/admin/products", { cache: "no-store" }),
        fetch("/api/admin/categories", { cache: "no-store" }),
      ]);
      if (prodRes.status === 401 || catRes.status === 401) {
        setAuthenticated(false);
        return;
      }
      const prodData = (await prodRes.json()) as { products?: Product[] };
      const catData = (await catRes.json()) as { categories?: Category[] };
      setProducts(Array.isArray(prodData.products) ? prodData.products : []);
      setCategories(Array.isArray(catData.categories) ? catData.categories : []);
    } catch {
      showError("Could not load products and categories. Please refresh.");
    } finally {
      setLoadingData(false);
    }
  }

  useEffect(() => {
    void checkSession();
  }, []);

  useEffect(() => {
    if (authenticated) {
      void loadCatalog();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated]);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(timer);
  }, [feedback]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError("");
    setLoggingIn(true);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          ...(turnstileToken ? { "cf-turnstile-response": turnstileToken } : {}),
        }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        user?: { email: string; role: string };
        error?: string;
      };
      if (!res.ok || !data.authenticated) {
        setAuthError(data.error ?? "Invalid email or password.");
        return;
      }
      setPassword("");
      setAdminUser(data.user ?? null);
      setAuthenticated(true);
    } catch {
      setAuthError("Unable to reach server. Please try again.");
    } finally {
      setLoggingIn(false);
      turnstileRef.current?.reset();
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setAuthenticated(false);
    setAdminUser(null);
    setProducts([]);
    setCategories([]);
    setFeedback(null);
    window.location.assign("/login");
  }

  function openAddSareeModal(defaultCategorySlug?: string) {
    setEditingProduct(null);
    setSareeName("");
    setSareeCategory(
      defaultCategorySlug ??
        categories.find((c) => c.slug === "sarees")?.slug ??
        categories[0]?.slug ??
        "",
    );
    setSareePrice("");
    setSareeComparePrice("");
    setSareeFeatured(activeTab === "featured");
    setSareeStatus("published");
    setSareeImages([]);
    setUploadProgress(0);
    setSareeFormError("");
    setSareeModalOpen(true);
  }

  function openEditSareeModal(product: Product) {
    setEditingProduct(product);
    setSareeName(product.title);
    setSareeCategory(product.category);
    setSareePrice(String(product.price));
    setSareeComparePrice(product.compareAtPrice ? String(product.compareAtPrice) : "");
    setSareeFeatured(Boolean(product.featured));
    setSareeStatus(product.status === "draft" ? "draft" : "published");
    setSareeImages(product.images.map((img) => ({ ...img })));
    setUploadProgress(0);
    setSareeFormError("");
    setSareeModalOpen(true);
  }

  function validateImageFiles(files: File[]): string | null {
    for (const file of files) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        return `"${file.name}" is not supported. Please use JPG, PNG, or WebP images.`;
      }
      if (file.size <= 0) {
        return `"${file.name}" is empty.`;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        return `"${file.name}" exceeds the 10 MB limit.`;
      }
    }
    return null;
  }

  async function handleMultiImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    event.target.value = "";

    const error = validateImageFiles(files);
    if (error) {
      setSareeFormError(error);
      return;
    }

    setSareeFormError("");
    setUploadingImages(true);
    setUploadProgress(5);
    try {
      const urls = await uploadImagesWithProgress(files, setUploadProgress);
      setSareeImages((prev) => [
        ...prev,
        ...urls.map((url) => ({ url, alt: sareeName.trim() || "Saree photo" })),
      ]);
      setUploadProgress(100);
    } catch (err) {
      setSareeFormError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingImages(false);
    }
  }

  async function handleReplaceImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || replaceIndex === null) return;

    const error = validateImageFiles([file]);
    if (error) {
      setSareeFormError(error);
      return;
    }

    const targetIdx = replaceIndex;
    setReplaceIndex(null);
    setSareeFormError("");
    setUploadingImages(true);
    setUploadProgress(5);
    try {
      const [url] = await uploadImagesWithProgress([file], setUploadProgress);
      if (url) {
        setSareeImages((prev) =>
          prev.map((img, i) =>
            i === targetIdx ? { url, alt: sareeName.trim() || img.alt } : img,
          ),
        );
      }
      setUploadProgress(100);
    } catch (err) {
      setSareeFormError(err instanceof Error ? err.message : "Failed to replace image.");
    } finally {
      setUploadingImages(false);
    }
  }

  function setMainImage(index: number) {
    if (index === 0) return;
    setSareeImages((prev) => {
      const copy = [...prev];
      const [chosen] = copy.splice(index, 1);
      return [chosen, ...copy];
    });
  }

  function removeImage(index: number) {
    setSareeImages((prev) => prev.filter((_, i) => i !== index));
  }

  function handleImageDragStart(index: number) {
    setDraggedIndex(index);
  }

  function handleImageDrop(targetIndex: number, event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (draggedIndex === null || draggedIndex === targetIndex) {
      setDraggedIndex(null);
      return;
    }
    setSareeImages((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(draggedIndex, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
    setDraggedIndex(null);
  }

  async function handleSaveSaree(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSareeFormError("");

    const trimmedName = sareeName.trim();
    const numericPrice = Number(sareePrice);
    const trimmedCompare = sareeComparePrice.trim();
    const numericCompare = trimmedCompare ? Number(trimmedCompare) : undefined;

    if (!trimmedName || trimmedName.length < 2) {
      setSareeFormError("Please enter the saree name.");
      return;
    }
    if (!sareeCategory) {
      setSareeFormError("Please select a category.");
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setSareeFormError("Please enter a valid selling price.");
      return;
    }
    if (numericCompare !== undefined && (!Number.isFinite(numericCompare) || numericCompare < 0)) {
      setSareeFormError("Please enter a valid original price.");
      return;
    }
    if (sareeImages.length === 0) {
      setSareeFormError("Please upload at least one saree image.");
      return;
    }

    setSavingSaree(true);
    try {
      const url = editingProduct
        ? `/api/admin/products/${editingProduct.id}`
        : "/api/admin/products";
      const method = editingProduct ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          category: sareeCategory,
          price: Math.round(numericPrice),
          compareAtPrice: numericCompare ? Math.round(numericCompare) : null,
          featured: sareeFeatured,
          status: sareeStatus,
          images: sareeImages.map((img) => ({ url: img.url, alt: trimmedName })),
        }),
      });
      const data = (await res.json()) as { product?: Product; error?: string };
      if (!res.ok) {
        setSareeFormError(data.error ?? "Failed to save saree.");
        return;
      }

      setSareeModalOpen(false);
      await loadCatalog();
      showSuccess(
        editingProduct
          ? `"${trimmedName}" updated successfully.`
          : sareeStatus === "draft"
            ? `"${trimmedName}" saved as Draft (hidden from customers).`
            : `"${trimmedName}" published to the website.`,
      );
    } catch {
      setSareeFormError("Network error while saving. Please try again.");
    } finally {
      setSavingSaree(false);
    }
  }

  async function quickPatchProduct(
    product: Product,
    patch: { status?: "published" | "draft"; featured?: boolean },
    successMessage: string,
  ) {
    setUpdatingProductId(product.id);
    try {
      const res = await fetch(`/api/admin/products/${product.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showError(data.error ?? "Update failed.");
        return;
      }
      await loadCatalog();
      showSuccess(successMessage);
    } catch {
      showError("Network error while updating saree.");
    } finally {
      setUpdatingProductId(null);
    }
  }

  function openQuickAddCategory(selectAfter: boolean) {
    setEditingCategory(null);
    setNewCategoryName("");
    setCategoryFormError("");
    setSelectCategoryAfterCreate(selectAfter);
    setCategoryModalOpen(true);
  }

  function openRenameCategory(category: Category) {
    setEditingCategory(category);
    setNewCategoryName(category.title);
    setCategoryFormError("");
    setSelectCategoryAfterCreate(false);
    setCategoryModalOpen(true);
  }

  async function handleSaveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCategoryFormError("");
    const trimmed = newCategoryName.trim();
    if (!trimmed || trimmed.length < 2) {
      setCategoryFormError("Please enter a category name.");
      return;
    }

    setSavingCategory(true);
    try {
      const isRename = Boolean(editingCategory);
      const url = isRename
        ? `/api/admin/categories/${editingCategory!.id}`
        : "/api/admin/categories";
      const method = isRename ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = (await res.json()) as { category?: Category; error?: string };
      if (!res.ok || !data.category) {
        setCategoryFormError(data.error ?? "Failed to save category.");
        return;
      }

      await loadCatalog();
      if (selectCategoryAfterCreate) {
        setSareeCategory(data.category.slug);
      }
      setCategoryModalOpen(false);
      showSuccess(
        isRename
          ? `Category renamed to "${data.category.title}".`
          : `Category "${data.category.title}" added.`,
      );
    } catch {
      setCategoryFormError("Network error while saving category.");
    } finally {
      setSavingCategory(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const url =
        deleteTarget.kind === "product"
          ? `/api/admin/products/${deleteTarget.item.id}`
          : `/api/admin/categories/${deleteTarget.item.id}`;
      const res = await fetch(url, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showError(data.error ?? "Delete failed.");
        setDeleteTarget(null);
        return;
      }
      const deletedTitle = deleteTarget.item.title;
      const deletedCategorySlug =
        deleteTarget.kind === "category" ? deleteTarget.item.slug : null;
      setDeleteTarget(null);
      if (deletedCategorySlug && selectedCategorySlug === deletedCategorySlug) {
        setSelectedCategorySlug(null);
      }
      await loadCatalog();
      showSuccess(
        deleteTarget.kind === "product"
          ? `"${deletedTitle}" deleted from the website.`
          : `Category "${deletedTitle}" deleted.`,
      );
    } catch {
      showError("Network error while deleting.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  function getCategoryTitle(slug: string): string {
    return categories.find((c) => c.slug === slug)?.title ?? slug;
  }

  function getCategoryProductCount(slug: string): number {
    return products.filter((p) => p.category === slug).length;
  }

  function getCategoryThumbnail(category: Category): string {
    const firstProductImage = products.find(
      (p) => p.category === category.slug && p.images[0]?.url,
    )?.images[0]?.url;
    return firstProductImage || category.image || "";
  }

  const publishedCount = useMemo(
    () => products.filter((p) => p.status !== "draft").length,
    [products],
  );
  const draftCount = useMemo(
    () => products.filter((p) => p.status === "draft").length,
    [products],
  );
  const featuredProducts = useMemo(
    () => products.filter((p) => p.featured),
    [products],
  );

  const selectedCategory = selectedCategorySlug
    ? categories.find((c) => c.slug === selectedCategorySlug) ?? null
    : null;

  function applySearchFilterSort(
    list: Product[],
    forcedCategorySlug?: string | null,
  ): Product[] {
    let result = list;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          getCategoryTitle(p.category).toLowerCase().includes(q),
      );
    }
    const effectiveCategory = forcedCategorySlug ?? categoryFilter;
    if (effectiveCategory && effectiveCategory !== "all") {
      result = result.filter((p) => p.category === effectiveCategory);
    }
    if (visibilityFilter === "published") {
      result = result.filter((p) => p.status !== "draft");
    } else if (visibilityFilter === "draft") {
      result = result.filter((p) => p.status === "draft");
    }
    const sorted = [...result];
    if (sortBy === "price-asc") {
      sorted.sort((a, b) => a.price - b.price);
    } else if (sortBy === "price-desc") {
      sorted.sort((a, b) => b.price - a.price);
    } else if (sortBy === "oldest") {
      sorted.sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
      if (sorted.every((p) => !p.createdAt)) sorted.reverse();
    } else {
      sorted.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
    }
    return sorted;
  }

  const filteredAllSarees = useMemo(
    () => applySearchFilterSort(products),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [products, categories, searchQuery, categoryFilter, visibilityFilter, sortBy],
  );

  const filteredCategorySarees = useMemo(
    () =>
      selectedCategory ? applySearchFilterSort(products, selectedCategory.slug) : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [products, categories, selectedCategory, searchQuery, visibilityFilter, sortBy],
  );

  function renderFilterBar(showCategoryFilter: boolean) {
    return (
      <div className="mt-5 grid grid-cols-2 gap-2.5 rounded-xl border border-[#1f1a15]/10 bg-white p-3 sm:flex sm:flex-wrap sm:items-center sm:gap-3 sm:p-3.5">
        <div className="relative col-span-2 min-w-0 sm:min-w-[200px] sm:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#857a6e]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saree by name…"
            className="h-11 w-full rounded-lg border border-[#1f1a15]/15 bg-[#faf8f4] pl-9 pr-3 text-base outline-none focus:border-[#9a7230] focus:bg-white sm:h-10 sm:text-sm"
          />
        </div>

        {showCategoryFilter && (
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="col-span-2 h-11 rounded-lg border border-[#1f1a15]/15 bg-[#faf8f4] px-3 text-sm font-medium text-[#1f1a15] outline-none focus:border-[#9a7230] sm:col-auto sm:h-10 sm:text-xs"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.title} ({getCategoryProductCount(cat.slug)})
              </option>
            ))}
          </select>
        )}

        <select
          value={visibilityFilter}
          onChange={(e) => setVisibilityFilter(e.target.value as VisibilityFilter)}
          aria-label="Filter by visibility"
          className="h-11 rounded-lg border border-[#1f1a15]/15 bg-[#faf8f4] px-3 text-sm font-medium text-[#1f1a15] outline-none focus:border-[#9a7230] sm:h-10 sm:text-xs"
        >
          <option value="all">All Status</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortOption)}
          aria-label="Sort sarees"
          className="h-11 rounded-lg border border-[#1f1a15]/15 bg-[#faf8f4] px-3 text-sm font-medium text-[#1f1a15] outline-none focus:border-[#9a7230] sm:h-10 sm:text-xs"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="price-asc">Price: Low to High</option>
          <option value="price-desc">Price: High to Low</option>
        </select>
      </div>
    );
  }

  function renderProductCard(product: Product) {
    const isDraft = product.status === "draft";
    const isBusy = updatingProductId === product.id;
    const hasDiscount =
      typeof product.compareAtPrice === "number" && product.compareAtPrice > product.price;

    return (
      <article
        key={product.id}
        className={`flex flex-col overflow-hidden rounded-xl border bg-white shadow-xs transition hover:shadow-sm ${
          isDraft ? "border-amber-200/80" : "border-[#1f1a15]/10"
        }`}
      >
        <div className="flex items-start gap-3.5 p-3.5 sm:gap-4 sm:p-4">
          <div className="relative h-28 w-[84px] shrink-0 overflow-hidden rounded-lg bg-[#f2eee7] sm:w-[92px]">
            {product.images[0]?.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.images[0].url}
                alt={product.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#9a7230]/40">
                <ImagePlus className="h-6 w-6" />
              </div>
            )}
            {product.images.length > 1 && (
              <span className="absolute bottom-1 right-1 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white">
                +{product.images.length - 1}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-block rounded-full bg-[#f4efe6] px-2 py-0.5 text-[10px] font-medium text-[#7d5b22]">
                {getCategoryTitle(product.category)}
              </span>
              <span
                className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  isDraft
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {isDraft ? "Draft" : "Published"}
              </span>
            </div>

            <h2 className="mt-1.5 line-clamp-2 font-serif text-xl font-medium leading-tight text-[#1f1a15]">
              {product.title}
            </h2>

            <div className="mt-1 flex flex-wrap items-baseline gap-2">
              <p className="text-base font-semibold lining-nums tabular-nums text-[#1f1a15]">
                {formatCurrency(product.price)}
              </p>
              {hasDiscount && (
                <p className="text-xs text-[#857a6e] line-through lining-nums tabular-nums">
                  {formatCurrency(product.compareAtPrice!)}
                </p>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void quickPatchProduct(
                    product,
                    { status: isDraft ? "published" : "draft" },
                    isDraft
                      ? `"${product.title}" is now Published on your website.`
                      : `"${product.title}" moved to Draft (hidden from customers).`,
                  )
                }
                className={`inline-flex min-h-9 items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition disabled:opacity-50 ${
                  isDraft
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                }`}
              >
                {isDraft ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                {isDraft ? "Publish" : "Set Draft"}
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void quickPatchProduct(
                    product,
                    { featured: !product.featured },
                    product.featured
                      ? `"${product.title}" removed from Featured.`
                      : `"${product.title}" marked as Featured.`,
                  )
                }
                className={`inline-flex min-h-9 items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition disabled:opacity-50 ${
                  product.featured
                    ? "border-[#9a7230]/40 bg-[#faf1df] text-[#825e25]"
                    : "border-[#1f1a15]/15 bg-white text-[#6b6259] hover:text-[#1f1a15]"
                }`}
              >
                <Star
                  className={`h-3 w-3 ${product.featured ? "fill-[#9a7230] text-[#9a7230]" : ""}`}
                />
                {product.featured ? "Featured" : "Feature"}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-auto flex items-center gap-2 border-t border-[#1f1a15]/10 bg-[#faf8f4] px-3.5 py-2.5 sm:px-4">
          <button
            type="button"
            onClick={() => openEditSareeModal(product)}
            className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#1f1a15]/15 bg-white px-3 py-2 text-xs font-medium text-[#1f1a15] transition hover:bg-[#f2eee7]"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget({ kind: "product", item: product })}
            className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 transition hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      </article>
    );
  }

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f6f2] text-[#1f1a15]">
        <Loader2 className="h-6 w-6 animate-spin text-[#9a7230]" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f6f2] px-4 py-12 text-[#1f1a15]">
        <div className="w-full max-w-md rounded-2xl border border-[#1f1a15]/10 bg-white p-6 shadow-sm sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#1f1a15] text-[#f8f6f2]">
            <Lock className="h-5 w-5" />
          </div>
          <div className="mt-5 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#9a7230]">
              GRAND Women&apos;s Collections
            </p>
            <h1 className="mt-2 font-serif text-3xl font-normal">Admin Login</h1>
            <p className="mt-2 text-sm text-[#6b6259]">
              Enter your password to manage sarees and categories.
            </p>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-email" className="mb-1.5 block text-xs font-medium text-[#4a423a]">
                Email
              </label>
              <input
                id="admin-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="Enter admin email"
                className="h-11 w-full rounded-lg border border-[#1f1a15]/20 bg-white px-3.5 text-base outline-none transition focus:border-[#9a7230] focus:ring-2 focus:ring-[#9a7230]/20 sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="mb-1.5 block text-xs font-medium text-[#4a423a]">
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="Enter admin password"
                className="h-11 w-full rounded-lg border border-[#1f1a15]/20 bg-white px-3.5 text-base outline-none transition focus:border-[#9a7230] focus:ring-2 focus:ring-[#9a7230]/20 sm:text-sm"
              />
            </div>

            {TURNSTILE_SITE_KEY && (
              <TurnstileWidget
                ref={turnstileRef}
                action="admin_login"
                theme="light"
                onToken={setTurnstileToken}
                className="flex justify-center"
              />
            )}

            {authError && (
              <div className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1f1a15] px-4 text-sm font-medium text-white transition hover:bg-[#3a3128] disabled:opacity-60"
            >
              {loggingIn && <Loader2 className="h-4 w-4 animate-spin" />}
              {loggingIn ? "Signing in…" : "Sign In"}
            </button>
          </form>

          <div className="mt-6 text-center">
            <Link href="/" className="text-xs text-[#6b6259] underline underline-offset-4 hover:text-[#1f1a15]">
              Back to storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "orders", label: "Orders & Tracking", icon: Package },
    { id: "customers", label: "Customers (CRM)", icon: Users },
    { id: "emails", label: "Email Drafts", icon: Mail },
    { id: "sarees", label: "All Sarees", icon: ShoppingBag, count: products.length },
    { id: "categories", label: "Categories", icon: FolderOpen, count: categories.length },
    { id: "featured", label: "Featured Sarees", icon: Star, count: featuredProducts.length },
    { id: "storefront", label: "Storefront", icon: Sparkles },
    { id: "security", label: "Security Alerts", icon: ShieldAlert },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#f8f6f2] text-[#1f1a15]">
      <div className="mx-auto grid min-h-screen max-w-[1440px] lg:grid-cols-[248px_minmax(0,1fr)]">
        {/* Sidebar (Desktop) & Sticky Top Bar (Mobile) */}
        <aside className="sticky top-0 z-30 border-b border-[#1f1a15]/10 bg-white/95 backdrop-blur-md lg:flex lg:h-screen lg:flex-col lg:border-b-0 lg:border-r lg:bg-white">
          <div className="flex items-center justify-between gap-2 px-4 py-3 lg:border-b lg:border-[#1f1a15]/10 lg:px-5 lg:py-6">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open admin menu"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#1f1a15]/12 text-[#1f1a15] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <p className="font-serif text-lg font-semibold leading-none tracking-[0.2em] lg:text-xl lg:tracking-[0.22em]">
                  GRAND
                </p>
                <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.2em] text-[#9a7230] lg:text-[10px]">
                  Admin Panel
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 lg:hidden">
              <button
                type="button"
                onClick={() => openAddSareeModal()}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#9a7230] px-3 text-xs font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
              <Link
                href="/shop"
                target="_blank"
                aria-label="View website"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#1f1a15]/12 text-[#4a423a]"
              >
                <ExternalLink className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <nav className="no-scrollbar hidden gap-1.5 overflow-x-auto p-3 lg:flex lg:flex-1 lg:flex-col lg:p-4" aria-label="Admin sections">
            {navItems.map(({ id, label, icon: Icon, count }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    setSelectedCategorySlug(null);
                  }}
                  className={`flex shrink-0 items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition ${
                    active
                      ? "bg-[#1f1a15] text-white"
                      : "text-[#574f47] hover:bg-[#f2eee7] hover:text-[#1f1a15]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                  {typeof count === "number" && (
                    <span
                      className={`ml-auto rounded-full px-2 py-0.5 text-[11px] lining-nums tabular-nums ${
                        active ? "bg-white/20 text-white" : "bg-[#f2eee7] text-[#574f47]"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden space-y-2 border-t border-[#1f1a15]/10 p-4 lg:block">
            {adminUser && (
              <div className="mb-2 rounded-lg bg-[#f8f6f2] px-3 py-2">
                <p className="truncate text-xs font-medium text-[#1f1a15]" title={adminUser.email}>
                  {adminUser.email}
                </p>
                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9a7230]">
                  {adminUser.role.replace("_", " ")}
                </p>
              </div>
            )}
            <Link
              href="/shop"
              target="_blank"
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#1f1a15]/15 px-3 py-2 text-xs font-medium text-[#4a423a] transition hover:bg-[#f8f6f2]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              View Website
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#6b6259] transition hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log out
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-10 lg:pb-10">
          {feedback && (
            <div
              role="status"
              className={`mb-6 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                feedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-800"
              }`}
            >
              <div className="flex items-center gap-2.5">
                {feedback.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Dismiss message"
                className="rounded p-1 hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* 1. DASHBOARD */}
          {activeTab === "dashboard" && (
            <div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="font-serif text-3xl font-normal sm:text-4xl">Dashboard</h1>
                  <p className="mt-1 text-sm text-[#6b6259]">
                    Simple overview of your sarees and categories.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openAddSareeModal()}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#9a7230] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#825e25]"
                >
                  <Plus className="h-4 w-4" />
                  Add Saree
                </button>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                <button
                  type="button"
                  onClick={() => setActiveTab("sarees")}
                  className="rounded-xl border border-[#1f1a15]/10 bg-white p-5 text-left transition hover:border-[#9a7230]/50"
                >
                  <p className="text-xs font-medium uppercase tracking-wider text-[#6b6259]">
                    Total Sarees
                  </p>
                  <p className="mt-2 font-serif text-4xl lining-nums tabular-nums">{products.length}</p>
                  <p className="mt-1 text-xs text-[#6b6259]">
                    {publishedCount} published · {draftCount} draft
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("categories")}
                  className="rounded-xl border border-[#1f1a15]/10 bg-white p-5 text-left transition hover:border-[#9a7230]/50"
                >
                  <p className="text-xs font-medium uppercase tracking-wider text-[#6b6259]">
                    Categories
                  </p>
                  <p className="mt-2 font-serif text-4xl lining-nums tabular-nums">{categories.length}</p>
                  <p className="mt-1 text-xs text-[#9a7230]">Click to manage →</p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("featured")}
                  className="rounded-xl border border-[#1f1a15]/10 bg-white p-5 text-left transition hover:border-[#9a7230]/50"
                >
                  <p className="text-xs font-medium uppercase tracking-wider text-[#6b6259]">
                    Featured Sarees
                  </p>
                  <p className="mt-2 font-serif text-4xl lining-nums tabular-nums">{featuredProducts.length}</p>
                  <p className="mt-1 text-xs text-[#6b6259]">Highlighted in store</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setVisibilityFilter("draft");
                    setActiveTab("sarees");
                  }}
                  className="rounded-xl border border-[#1f1a15]/10 bg-white p-5 text-left transition hover:border-[#9a7230]/50"
                >
                  <p className="text-xs font-medium uppercase tracking-wider text-[#6b6259]">
                    Drafts
                  </p>
                  <p className="mt-2 font-serif text-4xl lining-nums tabular-nums">{draftCount}</p>
                  <p className="mt-1 text-xs text-[#6b6259]">Hidden from customers</p>
                </button>
              </div>

              <div className="mt-8">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-2xl">Recent Sarees</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("sarees")}
                    className="text-xs font-medium text-[#9a7230] hover:underline"
                  >
                    View all →
                  </button>
                </div>
                {loadingData ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="h-6 w-6 animate-spin text-[#9a7230]" />
                  </div>
                ) : (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {products.slice(0, 6).map(renderProductCard)}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. ALL SAREES */}
          {activeTab === "sarees" && (
            <div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="font-serif text-3xl font-normal sm:text-4xl">All Sarees</h1>
                  <p className="mt-1 text-sm text-[#6b6259]">
                    Showing {filteredAllSarees.length} of {products.length} sarees.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openAddSareeModal()}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#9a7230] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#825e25]"
                >
                  <Plus className="h-4 w-4" />
                  Add Saree
                </button>
              </div>

              {renderFilterBar(true)}

              {loadingData ? (
                <div className="flex items-center justify-center py-24">
                  <Loader2 className="h-6 w-6 animate-spin text-[#9a7230]" />
                </div>
              ) : filteredAllSarees.length === 0 ? (
                <div className="mt-8 rounded-2xl border border-dashed border-[#1f1a15]/20 bg-white px-6 py-16 text-center">
                  <ShoppingBag className="mx-auto h-10 w-10 text-[#9a7230]/50" />
                  <p className="mt-4 font-serif text-2xl">No matching sarees</p>
                  <p className="mt-1 text-sm text-[#6b6259]">
                    Try clearing your search or filters, or add a new saree.
                  </p>
                </div>
              ) : (
                <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredAllSarees.map(renderProductCard)}
                </div>
              )}
            </div>
          )}

          {/* 3. CATEGORIES (with drill-down) */}
          {activeTab === "categories" && selectedCategory && (
            <div>
              <nav
                aria-label="Breadcrumb"
                className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-[#6b6259]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("dashboard");
                    setSelectedCategorySlug(null);
                  }}
                  className="hover:text-[#1f1a15] hover:underline"
                >
                  Dashboard
                </button>
                <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                <button
                  type="button"
                  onClick={() => setSelectedCategorySlug(null)}
                  className="hover:text-[#1f1a15] hover:underline"
                >
                  Categories
                </button>
                <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                <span className="font-medium text-[#1f1a15]">{selectedCategory.title}</span>
              </nav>

              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="font-serif text-3xl font-normal sm:text-4xl">
                    {selectedCategory.title}
                  </h1>
                  <p className="mt-1 text-sm text-[#6b6259]">
                    {filteredCategorySarees.length}{" "}
                    {filteredCategorySarees.length === 1 ? "product" : "products"} shown
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedCategorySlug(null)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#1f1a15]/15 bg-white px-3.5 text-xs font-medium text-[#1f1a15] transition hover:bg-[#f2eee7]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Categories
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("sarees");
                      setSelectedCategorySlug(null);
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#1f1a15]/15 bg-white px-3.5 text-xs font-medium text-[#1f1a15] transition hover:bg-[#f2eee7]"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    All Products
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddSareeModal(selectedCategory.slug)}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#9a7230] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#825e25]"
                  >
                    <Plus className="h-4 w-4" />
                    Add Saree
                  </button>
                </div>
              </div>

              {renderFilterBar(false)}

              {loadingData ? (
                <div className="flex items-center justify-center py-24">
                  <Loader2 className="h-6 w-6 animate-spin text-[#9a7230]" />
                </div>
              ) : filteredCategorySarees.length === 0 ? (
                <div className="mt-8 rounded-2xl border border-dashed border-[#1f1a15]/20 bg-white px-6 py-16 text-center">
                  <ShoppingBag className="mx-auto h-10 w-10 text-[#9a7230]/50" />
                  <p className="mt-4 font-serif text-2xl">
                    No sarees in {selectedCategory.title}
                  </p>
                  <p className="mt-1 text-sm text-[#6b6259]">
                    Click below to add a saree directly to this category.
                  </p>
                  <button
                    type="button"
                    onClick={() => openAddSareeModal(selectedCategory.slug)}
                    className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-[#9a7230] px-5 text-sm font-semibold text-white transition hover:bg-[#825e25]"
                  >
                    <Plus className="h-4 w-4" />
                    Add Saree to {selectedCategory.title}
                  </button>
                </div>
              ) : (
                <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredCategorySarees.map(renderProductCard)}
                </div>
              )}
            </div>
          )}

          {activeTab === "categories" && !selectedCategory && (
            <div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="font-serif text-3xl font-normal sm:text-4xl">Categories</h1>
                  <p className="mt-1 text-sm text-[#6b6259]">
                    Click any category to view and manage the sarees inside it.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("sarees");
                      setSelectedCategorySlug(null);
                    }}
                    className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-[#1f1a15]/15 bg-white px-4 text-xs font-medium text-[#1f1a15] transition hover:bg-[#f2eee7]"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    All Products
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickAddCategory(false)}
                    className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#9a7230] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#825e25]"
                  >
                    <Plus className="h-4 w-4" />
                    Add Category
                  </button>
                </div>
              </div>

              {loadingData ? (
                <div className="flex items-center justify-center py-24">
                  <Loader2 className="h-6 w-6 animate-spin text-[#9a7230]" />
                </div>
              ) : (
                <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {categories.map((category) => {
                    const count = getCategoryProductCount(category.slug);
                    const thumb = getCategoryThumbnail(category);
                    return (
                      <article
                        key={category.id}
                        className="group flex flex-col overflow-hidden rounded-xl border border-[#1f1a15]/10 bg-white shadow-xs transition hover:border-[#9a7230]/50 hover:shadow-sm"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedCategorySlug(category.slug)}
                          className="flex flex-1 items-center gap-4 p-4 text-left"
                        >
                          <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-[#f2eee7]">
                            {thumb ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={thumb}
                                alt={category.title}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#9a7230]/50">
                                <FolderOpen className="h-6 w-6" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h2 className="truncate font-serif text-xl font-medium text-[#1f1a15]">
                              {category.title}
                            </h2>
                            <p className="mt-1 text-sm text-[#6b6259]">
                              {count} {count === 1 ? "product" : "products"}
                            </p>
                            <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#9a7230]">
                              View sarees
                              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                            </p>
                          </div>
                        </button>
                        <div className="mt-auto flex items-center gap-2 border-t border-[#1f1a15]/10 bg-[#faf8f4] px-4 py-2.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openRenameCategory(category);
                            }}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#1f1a15]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#1f1a15] transition hover:bg-[#f2eee7]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget({ kind: "category", item: category });
                            }}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 4. FEATURED SAREES */}
          {activeTab === "featured" && (
            <div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="font-serif text-3xl font-normal sm:text-4xl">Featured Sarees</h1>
                  <p className="mt-1 text-sm text-[#6b6259]">
                    {featuredProducts.length} sarees currently marked as Featured.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openAddSareeModal()}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#9a7230] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#825e25]"
                >
                  <Plus className="h-4 w-4" />
                  Add Featured Saree
                </button>
              </div>

              {featuredProducts.length === 0 ? (
                <div className="mt-8 rounded-2xl border border-dashed border-[#1f1a15]/20 bg-white px-6 py-16 text-center">
                  <Star className="mx-auto h-10 w-10 text-[#9a7230]/50" />
                  <p className="mt-4 font-serif text-2xl">No featured sarees yet</p>
                  <p className="mt-1 text-sm text-[#6b6259]">
                    Click the star button on any saree in &ldquo;All Sarees&rdquo; to feature it.
                  </p>
                </div>
              ) : (
                <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {featuredProducts.map(renderProductCard)}
                </div>
              )}
            </div>
          )}

          {activeTab === "orders" && <OrdersPanel />}

          {activeTab === "customers" && <CustomersCrmPanel />}

          {activeTab === "emails" && <EmailDraftsPanel />}

          {activeTab === "storefront" && (
            <StorefrontEditor
              onFeedback={(type, text) => (type === "success" ? showSuccess(text) : showError(text))}
            />
          )}

          {activeTab === "security" && <SecurityAlertsPanel />}

          {/* 5. SETTINGS */}
          {activeTab === "settings" && (
            <div className="max-w-2xl">
              <h1 className="font-serif text-3xl font-normal sm:text-4xl">Settings</h1>
              <p className="mt-1 text-sm text-[#6b6259]">
                Simple store maintenance information.
              </p>

              <div className="mt-6 space-y-4">
                <div className="rounded-xl border border-[#1f1a15]/10 bg-white p-5">
                  <h2 className="font-medium text-[#1f1a15]">Catalog &amp; Image Storage</h2>
                  <p className="mt-1 text-sm text-[#6b6259]">
                    All sarees, categories, storefront banners, and collections are saved in{" "}
                    <code className="rounded bg-[#f2eee7] px-1.5 py-0.5 text-xs">Cloud Firestore</code>{" "}
                    with real-time live sync and instant path revalidation. Uploaded photos are stored securely in{" "}
                    <code className="rounded bg-[#f2eee7] px-1.5 py-0.5 text-xs">Cloudinary</code>.
                  </p>
                </div>

                <div className="rounded-xl border border-[#1f1a15]/10 bg-white p-5">
                  <h2 className="font-medium text-[#1f1a15]">Role-Based Admin Access</h2>
                  <p className="mt-1 text-sm text-[#6b6259]">
                    Signed in as{" "}
                    <span className="font-medium text-[#1f1a15]">
                      {adminUser?.email ?? "Administrator"}
                    </span>{" "}
                    with role{" "}
                    <code className="rounded bg-[#f2eee7] px-1.5 py-0.5 text-xs uppercase">
                      {(adminUser?.role ?? "admin").replace("_", " ")}
                    </code>
                    . Admin credentials are verified server-side via environment variables and protected by signed HttpOnly session cookies.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#1f1a15]/10 bg-white p-5">
                  <Link
                    href="/"
                    target="_blank"
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#1f1a15]/15 px-4 py-2 text-xs font-medium text-[#1f1a15] hover:bg-[#f2eee7]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Public Homepage
                  </Link>
                  <Link
                    href="/shop"
                    target="_blank"
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#1f1a15]/15 px-4 py-2 text-xs font-medium text-[#1f1a15] hover:bg-[#f2eee7]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Public Shop
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-red-200 px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-50 lg:hidden"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Log out
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile admin navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#1f1a15]/10 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        {(
          [
            { id: "dashboard", label: "Home", icon: LayoutDashboard },
            { id: "orders", label: "Orders", icon: Package },
            { id: "sarees", label: "Sarees", icon: ShoppingBag },
            { id: "storefront", label: "Store", icon: Sparkles },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                setSelectedCategorySlug(null);
              }}
              className={`flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 text-[10px] font-medium transition ${
                active ? "text-[#9a7230]" : "text-[#6b6259]"
              }`}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.2 : 1.7} />
              <span>{label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 text-[10px] font-medium transition ${
            activeTab === "customers" || activeTab === "emails" || activeTab === "categories" || activeTab === "featured" || activeTab === "security" || activeTab === "settings"
              ? "text-[#9a7230]"
              : "text-[#6b6259]"
          }`}
        >
          <Menu className="h-[18px] w-[18px]" strokeWidth={1.7} />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile Slide-Over Menu Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin menu"
        >
          <button
            type="button"
            aria-label="Close menu backdrop"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <div className="relative z-10 flex h-full w-[82vw] max-w-[300px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1f1a15]/10 px-5 py-4">
              <div>
                <p className="font-serif text-xl font-semibold tracking-[0.22em]">GRAND</p>
                <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#9a7230]">
                  Admin Panel
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#574f47] hover:bg-[#f2eee7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto p-3">
              {navItems.map(({ id, label, icon: Icon, count }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActiveTab(id);
                      setSelectedCategorySlug(null);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-4 text-sm font-medium transition ${
                      active ? "bg-[#1f1a15] text-white" : "text-[#4a423a] hover:bg-[#f2eee7]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{label}</span>
                    {typeof count === "number" && (
                      <span
                        className={`ml-auto rounded-full px-2 py-0.5 text-[11px] lining-nums tabular-nums ${
                          active ? "bg-white/20 text-white" : "bg-[#f2eee7] text-[#574f47]"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="space-y-2 border-t border-[#1f1a15]/10 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {adminUser && (
                <div className="rounded-lg bg-[#f8f6f2] px-3 py-2">
                  <p className="truncate text-xs font-medium text-[#1f1a15]">{adminUser.email}</p>
                  <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9a7230]">
                    {adminUser.role.replace("_", " ")}
                  </p>
                </div>
              )}
              <Link
                href="/shop"
                target="_blank"
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#1f1a15]/15 px-3 text-xs font-medium text-[#4a423a]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                View Website
              </Link>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-red-50 px-3 text-xs font-medium text-red-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                Log out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Saree Modal */}
      {sareeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="saree-modal-title"
        >
          <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-[#1f1a15]/10 pb-4">
              <h2 id="saree-modal-title" className="font-serif text-2xl font-normal">
                {editingProduct ? "Edit Saree" : "Add New Saree"}
              </h2>
              <button
                type="button"
                onClick={() => setSareeModalOpen(false)}
                aria-label="Close modal"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#6b6259] hover:bg-[#f2eee7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSaree} className="mt-5 space-y-5">
              {/* Multiple Saree Photos */}
              <div>
                <div className="mb-2 flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                  <label className="block text-sm font-medium text-[#1f1a15]">
                    Saree Photos ({sareeImages.length})
                  </label>
                  <span className="text-[11px] text-[#6b6259]">
                    Drag to reorder · First image is the main display photo
                  </span>
                </div>

                <input
                  ref={multiFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(e) => void handleMultiImageUpload(e)}
                  className="hidden"
                />
                <input
                  ref={replaceFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleReplaceImage(e)}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={uploadingImages}
                  onClick={() => multiFileInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#1f1a15]/20 bg-[#faf8f4] px-4 py-4 text-sm font-medium text-[#1f1a15] transition hover:border-[#9a7230] disabled:opacity-60"
                >
                  {uploadingImages ? (
                    <Loader2 className="h-5 w-5 animate-spin text-[#9a7230]" />
                  ) : (
                    <ImagePlus className="h-5 w-5 text-[#9a7230]" />
                  )}
                  <span>
                    {uploadingImages
                      ? `Uploading… ${uploadProgress}%`
                      : "Upload one or more photos (JPG, PNG, WebP · max 10 MB)"}
                  </span>
                </button>

                {uploadingImages && (
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#efeae0]">
                    <div
                      className="h-full bg-[#9a7230] transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}

                {sareeImages.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {sareeImages.map((img, index) => (
                      <div
                        key={`${img.url}-${index}`}
                        draggable
                        onDragStart={() => handleImageDragStart(index)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => handleImageDrop(index, e)}
                        className={`group relative overflow-hidden rounded-xl border bg-[#faf8f4] ${
                          index === 0
                            ? "border-[#9a7230] ring-2 ring-[#9a7230]/20"
                            : "border-[#1f1a15]/15"
                        }`}
                      >
                        <div className="relative aspect-[4/5] w-full bg-[#efeae0]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={img.url}
                            alt={img.alt}
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
                            <GripVertical className="h-3 w-3 cursor-grab" />
                            {index === 0 ? "Main" : `#${index + 1}`}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1 p-1.5">
                          {index !== 0 ? (
                            <button
                              type="button"
                              onClick={() => setMainImage(index)}
                              className="rounded bg-[#faf1df] px-1.5 py-1 text-[10px] font-medium text-[#825e25] hover:bg-[#f2e2c2]"
                            >
                              Set Main
                            </button>
                          ) : (
                            <span className="px-1.5 py-1 text-[10px] font-semibold text-[#9a7230]">
                              Main Photo
                            </span>
                          )}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title="Replace image"
                              aria-label="Replace image"
                              onClick={() => {
                                setReplaceIndex(index);
                                replaceFileInputRef.current?.click();
                              }}
                              className="rounded p-1 text-[#574f47] hover:bg-[#e8e2d8]"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Remove image"
                              aria-label="Remove image"
                              onClick={() => removeImage(index)}
                              className="rounded p-1 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Saree Name */}
              <div>
                <label htmlFor="saree-name" className="mb-1.5 block text-sm font-medium text-[#1f1a15]">
                  Saree Name
                </label>
                <input
                  id="saree-name"
                  type="text"
                  value={sareeName}
                  onChange={(e) => setSareeName(e.target.value)}
                  required
                  placeholder="e.g. Kanchipuram Gold Silk Saree"
                  className="h-11 w-full rounded-lg border border-[#1f1a15]/20 bg-white px-3.5 text-base outline-none focus:border-[#9a7230] focus:ring-2 focus:ring-[#9a7230]/20 sm:text-sm"
                />
              </div>

              {/* Category Dropdown + "+" Icon */}
              <div>
                <label htmlFor="saree-category" className="mb-1.5 block text-sm font-medium text-[#1f1a15]">
                  Saree Category
                </label>
                <div className="flex items-center gap-2">
                  <select
                    id="saree-category"
                    value={sareeCategory}
                    onChange={(e) => setSareeCategory(e.target.value)}
                    required
                    className="h-11 flex-1 rounded-lg border border-[#1f1a15]/20 bg-white px-3.5 text-base outline-none focus:border-[#9a7230] focus:ring-2 focus:ring-[#9a7230]/20 sm:text-sm"
                  >
                    <option value="" disabled>
                      Select a category
                    </option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.slug}>
                        {cat.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => openQuickAddCategory(true)}
                    title="Add new category"
                    aria-label="Add new category"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#9a7230]/40 bg-[#faf5eb] text-[#9a7230] transition hover:bg-[#9a7230] hover:text-white"
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Selling Price & Optional Original Price */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="saree-price" className="mb-1.5 block text-sm font-medium text-[#1f1a15]">
                    Selling Price (₹)
                  </label>
                  <input
                    id="saree-price"
                    type="number"
                    min="1"
                    step="1"
                    value={sareePrice}
                    onChange={(e) => setSareePrice(e.target.value)}
                    required
                    placeholder="e.g. 12500"
                    className="h-11 w-full rounded-lg border border-[#1f1a15]/20 bg-white px-3.5 text-base outline-none focus:border-[#9a7230] focus:ring-2 focus:ring-[#9a7230]/20 sm:text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="saree-compare-price" className="mb-1.5 block text-sm font-medium text-[#1f1a15]">
                    Original Price (₹) <span className="font-normal text-[#857a6e]">(optional)</span>
                  </label>
                  <input
                    id="saree-compare-price"
                    type="number"
                    min="0"
                    step="1"
                    value={sareeComparePrice}
                    onChange={(e) => setSareeComparePrice(e.target.value)}
                    placeholder="e.g. 15000"
                    className="h-11 w-full rounded-lg border border-[#1f1a15]/20 bg-white px-3.5 text-base outline-none focus:border-[#9a7230] focus:ring-2 focus:ring-[#9a7230]/20 sm:text-sm"
                  />
                </div>
              </div>

              {/* Visibility & Featured */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <span className="mb-1.5 block text-sm font-medium text-[#1f1a15]">
                    Visibility
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#1f1a15]/15 bg-[#faf8f4] p-1">
                    <button
                      type="button"
                      onClick={() => setSareeStatus("published")}
                      className={`flex h-9 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition ${
                        sareeStatus === "published"
                          ? "bg-emerald-600 text-white"
                          : "text-[#574f47] hover:bg-white"
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Published
                    </button>
                    <button
                      type="button"
                      onClick={() => setSareeStatus("draft")}
                      className={`flex h-9 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition ${
                        sareeStatus === "draft"
                          ? "bg-amber-500 text-white"
                          : "text-[#574f47] hover:bg-white"
                      }`}
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      Draft
                    </button>
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-sm font-medium text-[#1f1a15]">
                    Featured Product
                  </span>
                  <button
                    type="button"
                    onClick={() => setSareeFeatured((prev) => !prev)}
                    className={`flex h-[46px] w-full items-center justify-center gap-2 rounded-lg border text-xs font-medium transition ${
                      sareeFeatured
                        ? "border-[#9a7230] bg-[#faf1df] text-[#825e25]"
                        : "border-[#1f1a15]/15 bg-white text-[#574f47] hover:bg-[#faf8f4]"
                    }`}
                  >
                    <Star
                      className={`h-4 w-4 ${sareeFeatured ? "fill-[#9a7230] text-[#9a7230]" : ""}`}
                    />
                    {sareeFeatured ? "Marked as Featured" : "Mark as Featured"}
                  </button>
                </div>
              </div>

              {sareeFormError && (
                <div className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{sareeFormError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-[#1f1a15]/10 pt-4">
                <button
                  type="button"
                  onClick={() => setSareeModalOpen(false)}
                  className="h-10 rounded-lg border border-[#1f1a15]/15 px-4 text-sm font-medium text-[#4a423a] hover:bg-[#f2eee7]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSaree || uploadingImages}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1f1a15] px-5 text-sm font-medium text-white transition hover:bg-[#3a3128] disabled:opacity-60"
                >
                  {savingSaree && <Loader2 className="h-4 w-4 animate-spin" />}
                  {savingSaree
                    ? "Saving…"
                    : editingProduct
                      ? "Save Changes"
                      : sareeStatus === "draft"
                        ? "Save as Draft"
                        : "Save & Publish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add / Rename Category Modal */}
      {categoryModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="category-modal-title"
        >
          <div className="w-full max-w-sm rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-[#1f1a15]/10 pb-3">
              <h2 id="category-modal-title" className="font-serif text-2xl font-normal">
                {editingCategory ? "Rename Category" : "New Category"}
              </h2>
              <button
                type="button"
                onClick={() => setCategoryModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-[#6b6259] hover:bg-[#f2eee7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="mt-4 space-y-4">
              <div>
                <label htmlFor="category-name" className="mb-1.5 block text-sm font-medium text-[#1f1a15]">
                  Category Name
                </label>
                <input
                  id="category-name"
                  type="text"
                  autoFocus
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  required
                  placeholder="e.g. Banarasi Silk"
                  className="h-11 w-full rounded-lg border border-[#1f1a15]/20 bg-white px-3.5 text-base outline-none focus:border-[#9a7230] focus:ring-2 focus:ring-[#9a7230]/20 sm:text-sm"
                />
              </div>

              {categoryFormError && (
                <div className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{categoryFormError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(false)}
                  className="h-10 rounded-lg border border-[#1f1a15]/15 px-4 text-sm font-medium text-[#4a423a] hover:bg-[#f2eee7]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCategory}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#9a7230] px-4 text-sm font-semibold text-white transition hover:bg-[#825e25] disabled:opacity-60"
                >
                  {savingCategory && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingCategory ? "Save Name" : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="w-full max-w-sm rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:p-6">
            <h2 id="delete-modal-title" className="font-serif text-2xl font-normal">
              Confirm Delete
            </h2>
            <p className="mt-2 text-sm text-[#6b6259]">
              Are you sure you want to delete{" "}
              <strong className="text-[#1f1a15]">&ldquo;{deleteTarget.item.title}&rdquo;</strong>?
              {deleteTarget.kind === "product"
                ? " This will remove it from your public website."
                : " This category will be permanently removed."}
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="h-10 rounded-lg border border-[#1f1a15]/15 px-4 text-sm font-medium text-[#4a423a] hover:bg-[#f2eee7]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
