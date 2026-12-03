/**
 * Shared upload ceilings for Customer app media (dashboard + API).
 * Safe to import from client components (no server-only).
 */

export type CustomerAppMediaKind =
  | "product"
  | "deal"
  | "reel-poster"
  | "reel-video"
  | "leaderboard-reward";

/** Product, deal, reel poster, leaderboard reward images */
export const MAX_CUSTOMER_APP_IMAGE_BYTES = 5 * 1024 * 1024;

/** Reel video only */
export const MAX_CUSTOMER_APP_VIDEO_BYTES = 100 * 1024 * 1024;

export function isCustomerAppVideoKind(kind: CustomerAppMediaKind): boolean {
  return kind === "reel-video";
}

export function maxBytesForCustomerAppMedia(
  kind: CustomerAppMediaKind
): number {
  return isCustomerAppVideoKind(kind)
    ? MAX_CUSTOMER_APP_VIDEO_BYTES
    : MAX_CUSTOMER_APP_IMAGE_BYTES;
}

export function formatCustomerAppMediaMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 1 : 2);
}

export function customerAppMediaSizeError(
  kind: CustomerAppMediaKind,
  sizeBytes: number
): string | null {
  const max = maxBytesForCustomerAppMedia(kind);
  if (sizeBytes <= max) return null;
  const label = isCustomerAppVideoKind(kind) ? "Video" : "Image";
  return `${label} is ${formatCustomerAppMediaMb(sizeBytes)} MB — max is ${formatCustomerAppMediaMb(max)} MB.`;
}

export function customerAppMediaHint(kind: CustomerAppMediaKind): string {
  if (isCustomerAppVideoKind(kind)) {
    return "MP4, WebM, or MOV · max 100 MB";
  }
  return "JPEG, PNG, WebP, or GIF · max 5 MB";
}
