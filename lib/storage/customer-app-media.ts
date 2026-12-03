import "server-only";

import {
  isR2Configured,
  isSalonR2Path,
  r2DeleteObject,
  r2PutObject,
  r2SignedGetUrl,
  R2_ROOT,
  storageNotConfiguredError,
} from "@/lib/storage/r2";
import {
  customerAppMediaSizeError,
  isCustomerAppVideoKind,
  type CustomerAppMediaKind,
  MAX_CUSTOMER_APP_IMAGE_BYTES,
  MAX_CUSTOMER_APP_VIDEO_BYTES,
} from "@/lib/storage/customer-app-media-limits";

export type { CustomerAppMediaKind };
export {
  MAX_CUSTOMER_APP_IMAGE_BYTES,
  MAX_CUSTOMER_APP_VIDEO_BYTES,
} from "@/lib/storage/customer-app-media-limits";

const SIGNED_URL_SECONDS = 60 * 60 * 24 * 7; // 7 days

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);

function extFor(mime: string, kind: "image" | "video"): string | null {
  if (kind === "image") {
    if (mime === "image/png") return "png";
    if (mime === "image/webp") return "webp";
    if (mime === "image/gif") return "gif";
    if (mime === "image/jpeg") return "jpg";
    return null;
  }
  if (mime === "video/webm") return "webm";
  if (mime === "video/quicktime") return "mov";
  if (mime === "video/mp4") return "mp4";
  return null;
}

/** Windows / some browsers send empty File.type — infer from the filename. */
function mimeFromFileName(name: string): string | null {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  const map: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    mp4: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
  };
  return map[ext] ?? null;
}

function resolveMime(file: File): string {
  const raw = (file.type || "").trim().toLowerCase();
  if (raw && raw !== "application/octet-stream") return raw;
  return mimeFromFileName(file.name) || "application/octet-stream";
}

export function customerAppMediaKey(
  organizationId: string,
  customerAppId: string,
  kind: CustomerAppMediaKind,
  extension: string
): string {
  return `${R2_ROOT}/${organizationId}/customer-app/${customerAppId}/${kind}-${Date.now()}.${extension}`;
}

/** Turn stored path or external URL into a browser-ready URL. */
export async function resolveCustomerAppMediaUrl(
  value: string | null | undefined
): Promise<string | null> {
  if (!value?.trim()) return null;
  const v = value.trim();
  if (v.startsWith("http://") || v.startsWith("https://") || v.startsWith("data:")) {
    return v;
  }
  if (!isR2Configured() || !isSalonR2Path(v)) return v;
  try {
    return await r2SignedGetUrl(v, SIGNED_URL_SECONDS);
  } catch {
    return null;
  }
}

export async function resolveCustomerAppMediaUrls(
  values: (string | null | undefined)[]
): Promise<(string | null)[]> {
  return Promise.all(values.map((v) => resolveCustomerAppMediaUrl(v)));
}

export type UploadedCustomerAppMedia = {
  /** Persist this in image_url / video_url / poster_url */
  path: string;
  /** Immediate preview / display URL */
  url: string;
};

export async function uploadCustomerAppMediaFile(input: {
  organizationId: string;
  customerAppId: string;
  kind: CustomerAppMediaKind;
  file: File;
}): Promise<{ data?: UploadedCustomerAppMedia; error?: string }> {
  if (!isR2Configured()) {
    return { error: storageNotConfiguredError("Customer app media") };
  }

  const mime = resolveMime(input.file);
  const isVideo = isCustomerAppVideoKind(input.kind);
  if (isVideo) {
    if (!VIDEO_TYPES.has(mime)) {
      return { error: "Videos must be MP4, WebM, or MOV." };
    }
  } else if (!IMAGE_TYPES.has(mime)) {
    return {
      error:
        "Images must be JPEG, PNG, WebP, or GIF. (If your file is valid, rename it with .jpg / .png / .webp.)",
    };
  }

  const size = input.file.size;
  if (size <= 0) return { error: "Empty file." };
  const sizeError = customerAppMediaSizeError(input.kind, size);
  if (sizeError) return { error: sizeError };

  const ext = extFor(mime, isVideo ? "video" : "image");
  if (!ext) return { error: "Unsupported file type." };

  const key = customerAppMediaKey(
    input.organizationId,
    input.customerAppId,
    input.kind,
    ext
  );
  const buffer = Buffer.from(await input.file.arrayBuffer());
  try {
    await r2PutObject({ key, body: buffer, contentType: mime });
    const url = await r2SignedGetUrl(key, SIGNED_URL_SECONDS);
    return { data: { path: key, url } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Upload failed",
    };
  }
}

/** Resolve a stored path or signed URL back to an R2 object key. */
export function extractCustomerAppMediaPath(
  value: string | null | undefined
): string | null {
  if (!value?.trim()) return null;
  const v = value.trim();
  if (isSalonR2Path(v)) return v;
  try {
    const u = new URL(v);
    // Prefer query/key params some gateways attach.
    const keyParam =
      u.searchParams.get("key") ||
      u.searchParams.get("path") ||
      u.searchParams.get("object");
    if (keyParam && isSalonR2Path(decodeURIComponent(keyParam))) {
      return decodeURIComponent(keyParam);
    }
    const path = decodeURIComponent(u.pathname.replace(/^\/+/, ""));
    if (isSalonR2Path(path)) return path;
    const idx = path.indexOf(`${R2_ROOT}/`);
    if (idx >= 0) return path.slice(idx);
    // Some gateways prefix bucket name: bucket/saas_salon/...
    const parts = path.split("/");
    const rootIdx = parts.indexOf(R2_ROOT);
    if (rootIdx >= 0) return parts.slice(rootIdx).join("/");
    const salonIdx = parts.indexOf("salon");
    if (salonIdx >= 0) return parts.slice(salonIdx).join("/");
  } catch {
    /* not a URL */
  }
  return null;
}

/**
 * Value to persist in image_url / video_url columns.
 * Prefers the R2 object key; keeps legacy absolute URLs only when no key can be recovered.
 */
export function normalizeStoredCustomerAppMedia(
  value: string | null | undefined
): string | null {
  if (!value?.trim()) return null;
  const v = value.trim();
  const extracted = extractCustomerAppMediaPath(v);
  if (extracted) return extracted;
  if (/^https?:\/\//i.test(v) || v.startsWith("data:")) return v;
  return v;
}

/** Best-effort delete of one stored media value from R2. */
export async function deleteCustomerAppMedia(
  value: string | null | undefined
): Promise<void> {
  const path = extractCustomerAppMediaPath(value);
  if (!path || !isR2Configured()) return;
  try {
    await r2DeleteObject(path);
  } catch {
    /* soft-fail — DB row can still be removed */
  }
}

export async function deleteCustomerAppMediaMany(
  values: Array<string | null | undefined>
): Promise<void> {
  await Promise.all(values.map((v) => deleteCustomerAppMedia(v)));
}
