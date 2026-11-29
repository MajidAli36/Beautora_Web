"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  adjustPosLoyaltyPoints,
  getPosLoyaltyContext,
  lookupPosLoyaltyByPhone,
  previewPosLoyaltyQr,
  type PosLoyaltyContext,
  type PosLoyaltyLookup,
} from "@/lib/actions/pos-loyalty";
import {
  calculateEarnPoints,
  calculateRedeem,
  isPosVirtualCardEnabled,
} from "@/lib/customer-apps/loyalty-math";
import { notify } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, ChevronUp, CreditCard } from "lucide-react";

export type StagedLoyaltyRedeem = {
  mode: "phone" | "qr";
  points: number;
  discountAmount: number;
  /** Present when staging from QR — committed on Complete sale. */
  qrToken?: string;
};

type Props = {
  customerId: string;
  customerPhone: string | null | undefined;
  /** APP / LINKED members usually already have a Virtual Card. */
  customerType?: "INHOUSE" | "APP" | "LINKED" | null;
  /** Invoice total after current discount — used for earn preview. */
  cartNetSpend?: number;
  hasService?: boolean;
  hasProduct?: boolean;
  /** Remaining currency that can still be discounted (subtotal − discount + staged). */
  maxRedeemDiscount?: number;
  /** Bump after checkout so balance reloads if cashier stays on POS. */
  refreshKey?: number;
  /** Staged redeem waiting for Complete sale (not written to DB yet). */
  stagedRedeem?: StagedLoyaltyRedeem | null;
  /** Apply only stages cart discount — DB redeem happens on Complete sale. */
  onStageRedeem: (staged: StagedLoyaltyRedeem) => void;
  onClearStagedRedeem?: () => void;
};

function customerLikelyHasCard(lookup: PosLoyaltyLookup | null): boolean {
  // Auto-open only when there is a real points history/balance.
  // 0 pts stays collapsed (optional) so empty redeem UI does not clutter POS.
  if (!lookup) return false;
  return lookup.balance > 0 || lookup.recent.length > 0;
}

export function PosVirtualCardPanel({
  customerId,
  customerPhone,
  customerType = null,
  cartNetSpend = 0,
  hasService = false,
  hasProduct = false,
  maxRedeemDiscount = 0,
  refreshKey = 0,
  stagedRedeem = null,
  onStageRedeem,
  onClearStagedRedeem,
}: Props) {
  const [ctx, setCtx] = useState<PosLoyaltyContext | null>(null);
  const [lookup, setLookup] = useState<PosLoyaltyLookup | null>(null);
  const [pending, startTransition] = useTransition();
  const [redeemPts, setRedeemPts] = useState("");
  const [grantPts, setGrantPts] = useState("");
  const [qrToken, setQrToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  /** Optional panel — collapsed unless this customer already has a card. */
  const [expanded, setExpanded] = useState(false);
  const [manualExpand, setManualExpand] = useState(false);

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
    setManualExpand(false);
    if (!ctx?.available || !customerPhone) {
      setExpanded(false);
      return;
    }
    startTransition(() => {
      void lookupPosLoyaltyByPhone(customerPhone).then((res) => {
        if (res.error) {
          setLookup(null);
          setLookupError(res.error);
          setExpanded(false);
          return;
        }
        if (res.data) {
          setLookup(res.data);
          setLookupError(null);
          if (res.data.rules.min_redeem_points > 0) {
            setRedeemPts(String(res.data.rules.min_redeem_points));
          }
          setExpanded(customerLikelyHasCard(res.data));
        }
      });
    });
  }, [ctx?.available, customerPhone, customerId, customerType, refreshKey]);

  const hasCard = customerLikelyHasCard(lookup);
  const showPanel = expanded || manualExpand;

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

  // Hidden while loading, when loyalty is off, or when Customer App is not published.
  if (!isPosVirtualCardEnabled(ctx)) {
    return null;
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
      if (customerLikelyHasCard(res.data)) {
        setExpanded(true);
      }
    }
  }

  function stagePhoneRedeem() {
    if (!customerPhone) {
      notify.error("Select a customer with a phone number.");
      return;
    }
    if (!lookup || !ctx?.rules) {
      notify.error("Load the customer Virtual Card first.");
      return;
    }
    const calc = calculateRedeem(lookup.rules, {
      requestedPoints: Number(redeemPts),
      balance: lookup.balance,
      maxDiscountCurrency: maxRedeemDiscount,
    });
    if (calc.error || calc.pointsToRedeem < 1 || calc.discountAmount < 1) {
      notify.error(calc.error || "Nothing to redeem against this cart.");
      return;
    }
    onStageRedeem({
      mode: "phone",
      points: calc.pointsToRedeem,
      discountAmount: calc.discountAmount,
    });
    notify.success(
      `Staged ${calc.pointsToRedeem} pts · ${calc.discountAmount} off (commits on Complete sale)`
    );
  }

  async function stageQrRedeem() {
    if (!qrToken.trim()) {
      notify.error("Paste the customer's Virtual Card QR token.");
      return;
    }
    setBusy(true);
    try {
      const res = await previewPosLoyaltyQr({
        token: qrToken.trim(),
        points: Number(redeemPts) || ctx?.rules?.min_redeem_points || 0,
        maxDiscountCurrency: maxRedeemDiscount,
      });
      if (res.error) {
        notify.error(res.error);
        return;
      }
      if (!res.pointsToRedeem || !res.discountAmount) {
        notify.error("Nothing to redeem against this cart.");
        return;
      }
      onStageRedeem({
        mode: "qr",
        points: res.pointsToRedeem,
        discountAmount: res.discountAmount,
        qrToken: qrToken.trim(),
      });
      notify.success(
        `Staged QR ${res.pointsToRedeem} pts · ${res.discountAmount} off (commits on Complete sale)`
      );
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

  // Compact optional entry — customers without a card keep POS uncluttered.
  if (!showPanel) {
    return (
      <button
        type="button"
        onClick={() => setManualExpand(true)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-dashed border-border bg-muted/10 px-3 py-2.5 text-left transition-colors hover:bg-muted/20"
      >
        <span className="flex min-w-0 items-center gap-2">
          <CreditCard className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0">
            <span className="block text-sm font-medium text-foreground">
              Virtual Card
              <Badge variant="secondary" className="ml-2 text-[10px]">
                Optional
              </Badge>
            </span>
            <span className="block text-[11px] text-muted-foreground">
              {customerPhone
                ? pending
                  ? "Checking card…"
                  : hasCard
                    ? `${lookup?.balance ?? 0} pts available`
                    : "No card yet — open only if this customer uses points"
                : "Open to redeem QR or attach points after selecting a customer"}
            </span>
          </span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </button>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-primary/25 bg-primary/5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCard className="size-4 text-primary" />
          <p className="text-sm font-semibold">Virtual Card</p>
          <Badge className="text-[10px]">{hasCard ? "Live" : "Optional"}</Badge>
        </div>
        <div className="flex items-center gap-2">
          {lookup ? (
            <div className="text-right">
              <p className="text-base font-bold tabular-nums text-primary">
                {Math.max(0, lookup.balance - (stagedRedeem?.points ?? 0))} pts
              </p>
              {stagedRedeem ? (
                <p className="text-[11px] text-amber-700 dark:text-amber-400">
                  {stagedRedeem.points} pts staged · not deducted yet
                </p>
              ) : lookup.currencyValueEstimate > 0 ? (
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
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 px-2"
            onClick={() => {
              setManualExpand(false);
              setExpanded(false);
            }}
            aria-label="Hide Virtual Card"
          >
            <ChevronUp className="size-4" />
          </Button>
        </div>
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
              onClick={() => stagePhoneRedeem()}
            >
              Apply
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Apply only updates this cart. Points leave the card when you{" "}
            <span className="font-medium text-foreground">Complete sale</span>.
          </p>
          {stagedRedeem ? (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <Badge variant="secondary">
                Staged {stagedRedeem.points} pts · {stagedRedeem.discountAmount} off
              </Badge>
              {onClearStagedRedeem ? (
                <button
                  type="button"
                  className="text-muted-foreground underline underline-offset-2"
                  onClick={() => onClearStagedRedeem()}
                >
                  Clear
                </button>
              ) : null}
            </div>
          ) : null}
          {redeemPreview && !redeemPreview.error && redeemPreview.discountAmount > 0 ? (
            <p className="text-[11px] text-muted-foreground">
              Preview{" "}
              <span className="font-medium text-foreground">
                {redeemPreview.discountAmount} off
              </span>{" "}
              · {redeemPreview.pointsToRedeem} pts
              {redeemPreview.remainderPoints > 0
                ? ` · keep ${redeemPreview.remainderPoints}`
                : ""}
            </p>
          ) : redeemPreview?.error && redeemPts && hasCard ? (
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
            onClick={() => void stageQrRedeem()}
          >
            Apply QR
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
