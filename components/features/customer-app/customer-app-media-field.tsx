"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { salonUploadCustomerAppMedia } from "@/lib/actions/customer-apps-salon";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type MediaKind =
  | "product"
  | "deal"
  | "reel-poster"
  | "reel-video"
  | "leaderboard-reward";

export function CustomerAppMediaField({
  kind,
  label,
  valuePath,
  previewUrl,
  onChange,
  onBusyChange,
  disabled,
}: {
  kind: MediaKind;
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
  const [pending, start] = useTransition();
  const [localBusy, setLocalBusy] = useState(false);
  const [optimisticPreview, setOptimisticPreview] = useState("");
  const objectUrlRef = useRef<string | null>(null);
  const busy = pending || localBusy;
  const isVideo = kind === "reel-video";
  const shownPreview = optimisticPreview || previewUrl;

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  useEffect(() => {
    return () => onBusyChange?.(false);
  }, [onBusyChange]);

  useEffect(() => {
    return () => {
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
    clearOptimistic();
    onChange({ path: "", previewUrl: "" });
  }

  function takeFile(file: File | null) {
    if (!file) return;

    // Instant local preview so Save isn't pressed against a blank tile.
    clearOptimistic();
    const localUrl = URL.createObjectURL(file);
    objectUrlRef.current = localUrl;
    setOptimisticPreview(localUrl);

    setLocalBusy(true);
    start(async () => {
      try {
        const fd = new FormData();
        fd.set("kind", kind);
        fd.set("file", file, file.name);
        const res = await salonUploadCustomerAppMedia(fd);
        if (res.error || !res.path || !res.url) {
          toast.error(res.error || "Upload failed");
          clearOptimistic();
          return;
        }
        // Persist the storage key (path), not the temporary signed preview URL.
        onChange({ path: res.path, previewUrl: res.url });
        clearOptimistic();
        toast.success("Uploaded");
      } finally {
        setLocalBusy(false);
      }
    });
  }

  return (
    <div className="space-y-2">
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
            takeFile(e.target.files?.[0] ?? null);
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
      {busy ? (
        <p className="text-[11px] text-muted-foreground">
          Wait for the upload to finish before saving.
        </p>
      ) : null}
    </div>
  );
}
