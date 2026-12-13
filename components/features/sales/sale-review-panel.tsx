"use client";

import { useMemo, useState, useTransition } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { salonSubmitSaleReview } from "@/lib/actions/customer-apps-salon";
import { cn } from "@/lib/utils";

type SaleLine = {
  id: string;
  name: string;
  item_type: string;
  item_id: string;
};

type ExistingReview = {
  target_type: string;
  target_id: string;
  rating: number;
  comment: string;
};

function mapItemType(
  itemType: string
): "service" | "pos_product" | null {
  const t = itemType.toUpperCase();
  if (t === "SERVICE") return "service";
  if (t === "PRODUCT") return "pos_product";
  return null;
}

function StarPicker({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (n: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={disabled}
          aria-label={`${n} star${n === 1 ? "" : "s"}`}
          className="rounded p-0.5 text-amber-500 hover:scale-110 transition disabled:opacity-50"
          onClick={() => onChange(n)}
        >
          <Star
            className={cn("size-5", n <= value ? "fill-amber-500" : "fill-transparent")}
          />
        </button>
      ))}
    </div>
  );
}

export function SaleReviewPanel({
  saleId,
  items,
  existingReviews,
  customerAppEnabled,
}: {
  saleId: string;
  items: SaleLine[];
  existingReviews: ExistingReview[];
  customerAppEnabled: boolean;
}) {
  const reviewable = useMemo(() => {
    const seen = new Set<string>();
    const out: {
      key: string;
      targetType: "service" | "pos_product";
      targetId: string;
      name: string;
    }[] = [];
    for (const item of items) {
      const targetType = mapItemType(item.item_type);
      if (!targetType || !item.item_id) continue;
      const key = `${targetType}:${item.item_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        key,
        targetType,
        targetId: item.item_id,
        name: item.name,
      });
    }
    return out;
  }, [items]);

  const existingMap = useMemo(() => {
    const m = new Map<string, ExistingReview>();
    for (const r of existingReviews) {
      m.set(`${r.target_type}:${r.target_id}`, r);
    }
    return m;
  }, [existingReviews]);

  const [drafts, setDrafts] = useState<
    Record<string, { rating: number; comment: string }>
  >(() => {
    const init: Record<string, { rating: number; comment: string }> = {};
    for (const row of reviewable) {
      const ex = existingMap.get(`${row.targetType}:${row.targetId}`);
      init[row.key] = {
        rating: ex?.rating ?? 0,
        comment: ex?.comment ?? "",
      };
    }
    return init;
  });
  const [pending, start] = useTransition();

  if (!customerAppEnabled) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Star className="size-4 text-amber-500" /> Customer reviews
          </CardTitle>
          <CardDescription>
            Enable the Customer app to collect star reviews after POS sales. Reviews
            appear in Customer app → Reviews.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (reviewable.length === 0) {
    return null;
  }

  function saveOne(row: (typeof reviewable)[number]) {
    const draft = drafts[row.key];
    if (!draft?.rating) {
      toast.error("Pick 1–5 stars first");
      return;
    }
    start(async () => {
      const res = await salonSubmitSaleReview({
        saleId,
        targetType: row.targetType,
        targetId: row.targetId,
        targetName: row.name,
        rating: draft.rating,
        comment: draft.comment,
      });
      if (res.error) toast.error(res.error);
      else toast.success(`Saved ${draft.rating}★ for ${row.name}`);
    });
  }

  return (
    <Card className="border-amber-500/20">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Star className="size-4 fill-amber-500 text-amber-500" />
          Review this visit
        </CardTitle>
        <CardDescription>
          Collect 1–5 star feedback for services and products on this invoice. Bound to
          this sale and listed in Customer app → Reviews.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {reviewable.map((row) => {
          const draft = drafts[row.key] || { rating: 0, comment: "" };
          const saved = existingMap.get(`${row.targetType}:${row.targetId}`);
          return (
            <div
              key={row.key}
              className="rounded-lg border p-3 space-y-2 bg-muted/20"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-sm">{row.name}</p>
                  <p className="text-[11px] text-muted-foreground uppercase tracking-wide">
                    {row.targetType === "service" ? "Service" : "Product"}
                    {saved ? " · saved" : ""}
                  </p>
                </div>
                <StarPicker
                  value={draft.rating}
                  disabled={pending}
                  onChange={(n) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [row.key]: { ...draft, rating: n },
                    }))
                  }
                />
              </div>
              <Input
                placeholder="Optional comment"
                value={draft.comment}
                disabled={pending}
                onChange={(e) =>
                  setDrafts((prev) => ({
                    ...prev,
                    [row.key]: { ...draft, comment: e.target.value },
                  }))
                }
              />
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  disabled={pending || !draft.rating}
                  onClick={() => saveOne(row)}
                >
                  {saved ? "Update review" : "Save review"}
                </Button>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
