"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  customerAppMediaHint,
  customerAppMediaSizeError,
  isCustomerAppVideoKind,
  type CustomerAppMediaKind,
} from "@/lib/storage/customer-app-media-limits";

export function CustomerAppMediaField({
  kind,
  label,
  valuePath,
  previewUrl,
  onChange,
  onBusyChange,
  disabled,
}: {
  kind: CustomerAppMediaKind;
  label: string;
  /** R2 path (or legacy URL) stored in DB */
  valuePath: string;
  /** Browser-ready preview (signed URL or blob) */
  previewUrl: string;
  onChange: (next: { path: string; previewUrl: string }) => void;
  /** Parent can block Save while an upload is in flight. */
  onBusyChange?: (busy: boolean) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const onBusyChangeRef = useRef(onBusyChange);
  const onChangeRef = useRef(onChange);
  const uploadGenRef = useRef(0);
  const [busy, setBusy] = useState(false);
  const [optimisticPreview, setOptimisticPreview] = useState("");
  const objectUrlRef = useRef<string | null>(null);
  const isVideo = isCustomerAppVideoKind(kind);
  const shownPreview = optimisticPreview || previewUrl;
  const sizeHint = customerAppMediaHint(kind);

  useEffect(() => {
    onBusyChangeRef.current = onBusyChange;
  }, [onBusyChange]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onBusyChangeRef.current?.(busy);
  }, [busy]);

  useEffect(() => {
    return () => {
      uploadGenRef.current += 1; // invalidate in-flight handlers
      onBusyChangeRef.current?.(false);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  function clearOptimistic() {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setOptimisticPreview("");
  }

  function clear() {
    if (busy) return;
    uploadGenRef.current += 1;
    clearOptimistic();
    onChangeRef.current({ path: "", previewUrl: "" });
  }

  async function takeFile(file: File | null) {
    if (!file || disabled) return;

    // Same ceilings as the API: images 5 MB · reel video 100 MB.
    const tooBig = customerAppMediaSizeError(kind, file.size);
    if (tooBig) {
      toast.error(tooBig);
      return;
    }

    const gen = ++uploadGenRef.current;

    clearOptimistic();
    const localUrl = URL.createObjectURL(file);
    objectUrlRef.current = localUrl;
    setOptimisticPreview(localUrl);
    setBusy(true);

    try {
      const fd = new FormData();
      fd.set("kind", kind);
      // Keep original filename — Windows often sends empty MIME; server infers from extension.
      fd.set("file", file, file.name || `upload-${kind}.jpg`);

      const response = await fetch("/api/customer-app/media", {
        method: "POST",
        body: fd,
        credentials: "same-origin",
      });

      if (gen !== uploadGenRef.current) return;

      let payload: { error?: string; path?: string; url?: string } = {};
      try {
        payload = (await response.json()) as typeof payload;
      } catch {
        payload = {};
      }

      if (!response.ok || payload.error || !payload.path || !payload.url) {
        toast.error(
          payload.error ||
            (response.status === 401
              ? "Session expired — sign in again."
              : response.status === 413
                ? "Upload blocked (HTTP 413). On Contabo raise nginx client_max_body_size to 110m and reload nginx — Docker alone will not fix this."
                : "Upload failed")
        );
        clearOptimistic();
        return;
      }

      // Always write through the latest parent setter (avoids stale closures).
      onChangeRef.current({ path: payload.path, previewUrl: payload.url });
      clearOptimistic();
      toast.success("Uploaded");
    } catch (err) {
      if (gen !== uploadGenRef.current) return;
      toast.error(err instanceof Error ? err.message : "Upload failed");
      clearOptimistic();
    } finally {
      if (gen === uploadGenRef.current) setBusy(false);
    }
  }

  return (
    <div className="space-y-2" data-media-kind={kind}>
      <label className="text-xs text-muted-foreground">{label}</label>
      <div
        className={cn(
          "relative overflow-hidden rounded-lg border bg-muted/30",
          isVideo ? "aspect-video max-w-md" : "aspect-square max-w-[180px]"
        )}
      >
        {shownPreview ? (
          isVideo ? (
            <video
              src={shownPreview}
              controls
              className="size-full object-contain bg-black"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shownPreview} alt="" className="size-full object-cover" />
          )
        ) : (
          <button
            type="button"
            disabled={disabled || busy}
            onClick={() => inputRef.current?.click()}
            className="flex size-full min-h-[120px] flex-col items-center justify-center gap-2 p-4 text-sm text-muted-foreground hover:bg-muted/50"
          >
            <ImagePlus className="size-6" />
            <span>Upload {isVideo ? "video" : "image"}</span>
          </button>
        )}

        {busy ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/80">
            <Loader2 className="size-6 animate-spin text-primary" />
            <span className="text-xs font-medium">Uploading…</span>
          </div>
        ) : null}

        <input
          ref={inputRef}
          type="file"
          className="sr-only"
          disabled={disabled || busy}
          accept={
            isVideo
              ? "video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
              : "image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
          }
          onChange={(e) => {
            void takeFile(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || busy}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Upload className="size-3.5" />
          )}
          {busy ? "Uploading…" : previewUrl || valuePath ? "Replace" : "Upload"}
        </Button>
        {previewUrl || valuePath || optimisticPreview ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled || busy}
            onClick={clear}
          >
            <Trash2 className="size-3.5" />
            Remove
          </Button>
        ) : null}
      </div>
      <p className="text-[11px] text-muted-foreground">{sizeHint}</p>
      {busy ? (
        <p className="text-[11px] text-muted-foreground">
          Wait for the upload to finish before saving
          {isVideo ? " (large videos can take a minute)." : "."}
        </p>
      ) : null}
    </div>
  );
}
