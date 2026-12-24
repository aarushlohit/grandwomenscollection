import { promises as fs } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { categories as seedCategories, products as seedProducts } from "@/lib/data/catalog";
import type { Category, Product } from "@/types";

export interface CatalogData {
  products: Product[];
  categories: Category[];
}

const DATA_DIR = path.join(process.cwd(), "data");
const CATALOG_FILE = path.join(DATA_DIR, "catalog.json");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

const ALLOWED_IMAGE_TYPES = new Map<string, string>([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

function detectImageExtensionFromBytes(buffer: Buffer): ".jpg" | ".png" | ".webp" | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return ".jpg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return ".png";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return ".webp";
  }
  return null;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

async function ensureDirectories() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
}

export async function readCatalog(): Promise<CatalogData> {
  await ensureDirectories();
  try {
    const raw = await fs.readFile(CATALOG_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<CatalogData>;
    if (Array.isArray(parsed.products) && Array.isArray(parsed.categories)) {
      return {
        products: parsed.products,
        categories: parsed.categories,
      };
    }
  } catch {
    // Seed from existing static catalog on first run or missing file.
  }

  const initial: CatalogData = {
    products: seedProducts,
    categories: seedCategories,
  };
  await writeCatalog(initial);
  return initial;
}

export async function writeCatalog(data: CatalogData): Promise<void> {
  await ensureDirectories();
  const tempFile = `${CATALOG_FILE}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tempFile, CATALOG_FILE);
}

export async function saveUploadedImage(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error("Please upload a valid JPG, PNG, or WebP image.");
  }
  if (file.size <= 0) {
    throw new Error("The selected image file is empty.");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("Image must be 10 MB or smaller.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detectedExt = detectImageExtensionFromBytes(buffer);
  if (!detectedExt) {
    throw new Error("Uploaded file content is not a valid JPG, PNG, or WebP image.");
  }

  await ensureDirectories();
  const filename = `saree-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${detectedExt}`;
  await fs.writeFile(path.join(UPLOADS_DIR, filename), buffer);
  return `/api/uploads/${filename}`;
}

export async function deleteUploadedImageIfManaged(imageUrl: string | undefined): Promise<void> {
  if (!imageUrl || !imageUrl.startsWith("/api/uploads/")) return;
  const filename = path.basename(imageUrl);
  if (!/^saree-[0-9]+-[a-f0-9]+\.(jpg|png|webp)$/.test(filename)) return;
  try {
    await fs.unlink(path.join(UPLOADS_DIR, filename));
  } catch {
    // Ignore missing file on cleanup.
  }
}

export function getUploadFilePath(filename: string): string | null {
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return null;
  if (filename.includes("..")) return null;
  const ext = path.extname(filename).toLowerCase();
  if (![".jpg", ".jpeg", ".png", ".webp"].includes(ext)) return null;
  const resolved = path.resolve(UPLOADS_DIR, path.basename(filename));
  const baseDir = path.resolve(UPLOADS_DIR) + path.sep;
  if (!resolved.startsWith(baseDir)) return null;
  return resolved;
}

export function getMimeTypeForExtension(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}
