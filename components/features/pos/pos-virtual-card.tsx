"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  adjustPosLoyaltyPoints,
  getPosLoyaltyContext,
  lookupPosLoyaltyByPhone,
  redeemPosLoyaltyByPhone,
  redeemPosLoyaltyQr,
  type PosLoyaltyContext,
  type PosLoyaltyLookup,
} from "@/lib/actions/pos-loyalty";
import {
  calculateEarnPoints,
  calculateRedeem,
} from "@/lib/customer-apps/loyalty-math";
import { notify } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { CreditCard } from "lucide-react";

type Props = {
  customerId: string;
  customerPhone: string | null | undefined;
  /** Invoice total after current discount — used for earn preview. */
  cartNetSpend?: number;
  hasService?: boolean;
  hasProduct?: boolean;
  /** Remaining currency that can still be discounted (subtotal − discount). */
  maxRedeemDiscount?: number;
  /** Bump after checkout so balance reloads if cashier stays on POS. */
  refreshKey?: number;
  onApplyDiscount: (amount: number) => void;
};

export function PosVirtualCardPanel({
  customerId,
  customerPhone,
  cartNetSpend = 0,
  hasService = false,
  hasProduct = false,
  maxRedeemDiscount = 0,
  refreshKey = 0,
  onApplyDiscount,
}: Props) {
  const [ctx, setCtx] = useState<PosLoyaltyContext | null>(null);
  const [lookup, setLookup] = useState<PosLoyaltyLookup | null>(null);
  const [pending, startTransition] = useTransition();
  const [redeemPts, setRedeemPts] = useState("");
  const [grantPts, setGrantPts] = useState("");
  const [qrToken, setQrToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  useEffect(() => {
    startTransition(() => {
      void getPosLoyaltyContext().then(setCtx);
    });
  }, []);

  useEffect(() => {
    setLookup(null);
    setLookupError(null);
    setRedeemPts("");
    setGrantPts("");
    setQrToken("");
    if (!ctx?.available || !customerPhone) return;
    startTransition(() => {
      void lookupPosLoyaltyByPhone(customerPhone).then((res) => {
        if (res.error) {
          setLookup(null);
          setLookupError(res.error);
          return;
        }
        if (res.data) {
          setLookup(res.data);
          setLookupError(null);
          if (res.data.rules.min_redeem_points > 0) {
            setRedeemPts(String(res.data.rules.min_redeem_points));
          }
        }
      });
    });
  }, [ctx?.available, customerPhone, customerId, refreshKey]);

  const redeemPreview = useMemo(() => {
    if (!lookup || !ctx?.rules) return null;
    const requested = Number(redeemPts);
    if (!Number.isFinite(requested) || requested < 1) return null;
    return calculateRedeem(lookup.rules, {
      requestedPoints: requested,
      balance: lookup.balance,
      maxDiscountCurrency: maxRedeemDiscount,
    });
  }, [lookup, ctx?.rules, redeemPts, maxRedeemDiscount]);

  const earnPreview = useMemo(() => {
    if (!ctx?.rules || cartNetSpend <= 0) return null;
    return calculateEarnPoints(ctx.rules, {
      netSpend: cartNetSpend,
      hasService,
      hasProduct,
    });
  }, [ctx?.rules, cartNetSpend, hasService, hasProduct]);

  if (!ctx) {
    return (
      <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
        Checking Virtual Card…
      </div>
    );
  }

  if (!ctx.available) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-muted/10 p-3">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <CreditCard className="size-4" />
          Virtual Card
          <Badge variant="secondary" className="text-[10px]">
            Off
          </Badge>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {ctx.reason ||
            "Enable & publish the Customer App with Points & rules to use Virtual Card on POS."}
        </p>
      </div>
    );
  }

  async function refresh() {
    if (!customerPhone) return;
    const res = await lookupPosLoyaltyByPhone(customerPhone);
    if (res.error) {
      setLookupError(res.error);
      return;
    }
    if (res.data) {
      setLookup(res.data);
      setLookupError(null);
    }
  }

  async function onRedeemPhone() {
    if (!customerPhone) {
      notify.error("Select a customer with a phone number.");
      return;
    }
    setBusy(true);
    try {
      const res = await redeemPosLoyaltyByPhone({
        phone: customerPhone,
        points: Number(redeemPts),
        salonCustomerId: customerId || null,
        maxDiscountCurrency: maxRedeemDiscount,
        reason: "POS service redeem",
      });
      if (res.error) {
        notify.error(res.error);
        return;
      }
      if (res.discountAmount && res.discountAmount > 0) {
        onApplyDiscount(res.discountAmount);
        const kept =
          res.remainderPoints && res.remainderPoints > 0
            ? ` · ${res.remainderPoints} pts kept`
            : "";
        notify.success(
          `Redeemed ${res.redeemed} pts · ${res.discountAmount} off${kept}`
        );
      } else {
        notify.success(`Redeemed ${res.redeemed} points`);
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function onRedeemQr() {
    if (!qrToken.trim()) {
      notify.error("Paste the customer's Virtual Card QR token.");
      return;
    }
    setBusy(true);
    try {
      const res = await redeemPosLoyaltyQr({
        token: qrToken.trim(),
        points: Number(redeemPts) || ctx?.rules?.min_redeem_points || 0,
        reason: "POS QR redeem",
        maxDiscountCurrency: maxRedeemDiscount,
      });
      if (res.error) {
        notify.error(res.error);
        return;
      }
      if (res.discountAmount && res.discountAmount > 0) {
        onApplyDiscount(res.discountAmount);
      }
      notify.success(
        `QR redeemed ${res.redeemed} pts` +
          (res.discountAmount ? ` · ${res.discountAmount} off` : "")
      );
      setQrToken("");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function onGrant() {
    if (!customerPhone) {
      notify.error("Select a customer with a phone number.");
      return;
    }
    const delta = Math.trunc(Number(grantPts));
    if (!delta) {
      notify.error("Enter points to add (positive) or remove (negative).");
      return;
    }
    setBusy(true);
    try {
      const res = await adjustPosLoyaltyPoints({
        phone: customerPhone,
        delta,
        salonCustomerId: customerId || null,
        reason: delta > 0 ? "POS receptionist add" : "POS receptionist adjust",
      });
      if (res.error) {
        notify.error(res.error);
        return;
      }
      notify.success(
        delta > 0
          ? `Added ${delta} points · balance ${res.balance}`
          : `Adjusted ${delta} points · balance ${res.balance}`
      );
      setGrantPts("");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-primary/25 bg-primary/5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCard className="size-4 text-primary" />
          <p className="text-sm font-semibold">Virtual Card</p>
          <Badge className="text-[10px]">Live</Badge>
        </div>
        {lookup ? (
          <div className="text-right">
            <p className="text-base font-bold tabular-nums text-primary">
              {lookup.balance} pts
            </p>
            {lookup.currencyValueEstimate > 0 ? (
              <p className="text-[11px] text-muted-foreground">
                ≈ {lookup.currencyValueEstimate} redeemable off
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {customerPhone
              ? pending
                ? "Loading points…"
                : lookupError || "No card yet — add points to create"
              : "Select customer with phone"}
          </p>
        )}
      </div>

      {ctx.rulesSummary?.length ? (
        <ul className="space-y-0.5 text-[11px] leading-snug text-muted-foreground">
          {ctx.rulesSummary.slice(0, 4).map((line) => (
            <li key={line}>• {line}</li>
          ))}
        </ul>
      ) : null}

      {earnPreview && earnPreview.total > 0 ? (
        <p className="rounded-md bg-background/60 px-2 py-1.5 text-[11px] text-muted-foreground">
          This sale will earn{" "}
          <span className="font-semibold text-foreground">
            +{earnPreview.total} pts
          </span>
          {earnPreview.spendPoints > 0
            ? ` (spend ${earnPreview.spendPoints}`
            : " ("}
          {earnPreview.bookingBonus > 0
            ? `${earnPreview.spendPoints > 0 ? " + " : ""}service ${earnPreview.bookingBonus}`
            : ""}
          {earnPreview.productBonus > 0
            ? `${earnPreview.spendPoints > 0 || earnPreview.bookingBonus > 0 ? " + " : ""}product ${earnPreview.productBonus}`
            : ""}
          )
        </p>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-xs">Redeem points → discount</Label>
          <div className="flex gap-2">
            <Input
              type="number"
              min={ctx.rules?.min_redeem_points ?? 0}
              className="h-8"
              value={redeemPts}
              onChange={(e) => setRedeemPts(e.target.value)}
              placeholder={String(ctx.rules?.min_redeem_points ?? 100)}
              disabled={!customerPhone || busy}
            />
            <Button
              type="button"
              size="sm"
              className="h-8 shrink-0"
              disabled={!customerPhone || busy || !!redeemPreview?.error}
              onClick={() => void onRedeemPhone()}
            >
              Apply
            </Button>
          </div>
          {redeemPreview && !redeemPreview.error && redeemPreview.discountAmount > 0 ? (
            <p className="text-[11px] text-muted-foreground">
              Will apply{" "}
              <span className="font-medium text-foreground">
                {redeemPreview.discountAmount} off
              </span>{" "}
              · deduct {redeemPreview.pointsToRedeem} pts
              {redeemPreview.remainderPoints > 0
                ? ` · keep ${redeemPreview.remainderPoints}`
                : ""}
            </p>
          ) : redeemPreview?.error && redeemPts ? (
            <p className="text-[11px] text-amber-700 dark:text-amber-400">
              {redeemPreview.error}
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Add / adjust points</Label>
          <div className="flex gap-2">
            <Input
              type="number"
              className="h-8"
              value={grantPts}
              onChange={(e) => setGrantPts(e.target.value)}
              placeholder="+50 or -20"
              disabled={!customerPhone || busy}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 shrink-0"
              disabled={!customerPhone || busy}
              onClick={() => void onGrant()}
            >
              Save
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Or paste mobile QR token</Label>
        <div className="flex gap-2">
          <Input
            className="h-8 font-mono text-xs"
            value={qrToken}
            onChange={(e) => setQrToken(e.target.value)}
            placeholder="btr1.… customer refreshes card in app"
            disabled={busy}
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-8 shrink-0"
            disabled={busy}
            onClick={() => void onRedeemQr()}
          >
            Scan
          </Button>
        </div>
      </div>

      {lookup?.recent?.length ? (
        <div className="border-t border-border/60 pt-2">
          <p className="mb-1 text-[11px] font-medium text-muted-foreground">
            Recent points
          </p>
          <ul className="space-y-0.5">
            {lookup.recent.slice(0, 4).map((row, i) => (
              <li
                key={`${row.created_at}-${i}`}
                className="flex items-center justify-between gap-2 text-[11px] tabular-nums"
              >
                <span className="truncate text-muted-foreground">{row.reason}</span>
                <span
                  className={
                    row.delta_points >= 0
                      ? "font-medium text-emerald-700 dark:text-emerald-400"
                      : "font-medium text-rose-700 dark:text-rose-400"
                  }
                >
                  {row.delta_points > 0 ? "+" : ""}
                  {row.delta_points}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
