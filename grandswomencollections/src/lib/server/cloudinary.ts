import crypto from "node:crypto";

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

function getCloudinaryConfig(): {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
} {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  const folder = process.env.CLOUDINARY_UPLOAD_FOLDER?.trim() || "grand-womens/products";

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.",
    );
  }
  return { cloudName, apiKey, apiSecret, folder };
}

function hasValidImageMagicBytes(buffer: Buffer): boolean {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return true; // JPEG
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
    return true; // PNG
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return true; // WebP
  }
  return false;
}

function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): string {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return crypto.createHash("sha1").update(`${payload}${apiSecret}`).digest("hex");
}

export function extractCloudinaryPublicId(imageUrl: string | undefined): string | null {
  if (!imageUrl) return null;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const folder = (process.env.CLOUDINARY_UPLOAD_FOLDER?.trim() || "grand-womens/products").replace(/^\/+|\/+$/g, "");
  if (!cloudName) return null;
  try {
    const parsed = new URL(imageUrl);
    if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com") return null;
    const prefix = `/${cloudName}/image/upload/`;
    if (!parsed.pathname.startsWith(prefix)) return null;
    let rest = parsed.pathname.slice(prefix.length);
    // Strip optional version segment (e.g., v1700000000/)
    rest = rest.replace(/^v\d+\//, "");
    // Strip file extension
    const dotIndex = rest.lastIndexOf(".");
    const rawId = dotIndex > 0 ? rest.slice(0, dotIndex) : rest;
    if (!rawId) return null;
    const publicId = decodeURIComponent(rawId);
    // Reject traversal, control chars, or IDs outside the managed upload folder.
    if (
      publicId.includes("..") ||
      publicId.includes("\\") ||
      /[\u0000-\u001f\u007f]/.test(publicId) ||
      !publicId.startsWith(`${folder}/`)
    ) {
      return null;
    }
    return publicId;
  } catch {
    return null;
  }
}

export async function uploadImageToCloudinary(file: File): Promise<string> {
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
  if (!hasValidImageMagicBytes(buffer)) {
    throw new Error("Uploaded file content is not a valid JPG, PNG, or WebP image.");
  }

  const { cloudName, apiKey, apiSecret, folder } = getCloudinaryConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams({ folder, timestamp }, apiSecret);

  const formData = new FormData();
  const blob = new Blob([buffer], { type: file.type });
  formData.append("file", blob, `saree-${Date.now()}`);
  formData.append("api_key", apiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("folder", folder);
  formData.append("signature", signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: "POST",
    body: formData,
    signal: AbortSignal.timeout(25_000),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    secure_url?: string;
    error?: { message?: string };
  };

  if (!response.ok || !payload.secure_url) {
    throw new Error(payload.error?.message || "Cloudinary image upload failed.");
  }

  return payload.secure_url;
}

export async function deleteCloudinaryImageIfManaged(imageUrl: string | undefined): Promise<void> {
  const publicId = extractCloudinaryPublicId(imageUrl);
  if (!publicId) return;

  try {
    const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signCloudinaryParams({ public_id: publicId, timestamp }, apiSecret);

    const body = new URLSearchParams({
      public_id: publicId,
      api_key: apiKey,
      timestamp: String(timestamp),
      signature,
    });

    await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    // Do not fail product updates/deletes if remote image cleanup fails.
  }
}
