"use client";

import { useCallback, useState } from "react";
import type { ProductIntent } from "@/lib/auth/account-types";
import type { AppMode } from "@/lib/marketplace/constants";
import { setAppMode } from "@/lib/marketplace/actions";
import { notify } from "@/lib/toast";
import {
  canAccessWorkspace,
  getWorkspace,
  pathMatchesWorkspace,
  type WorkspaceId,
} from "@/lib/workspaces";

function confirmLeaveIfUnsaved(): boolean {
  if (typeof document === "undefined") return true;
  const dirty = document.querySelector('[data-unsaved-changes="true"]');
  if (!dirty) return true;
  return window.confirm(
    "You have unsaved changes. Leave this page and switch workspace anyway?"
  );
}

function currentPathname(): string {
  if (typeof window === "undefined") return "";
  return window.location.pathname;
}

/** Hard navigate so cookie + URL cannot desync (soft push/refresh raced). */
function hardNavigate(href: string) {
  window.location.assign(href);
}

export type UseWorkspaceSwitchOptions = {
  mode: AppMode;
  productIntent?: ProductIntent | null;
  customerAppEnabled?: boolean;
  /** Called after a successful switch (e.g. close a popover). */
  onSwitched?: () => void;
};

/** Shared Salon POS · Marketplace · App dashboard switch — used by sidebar + app launcher. */
export function useWorkspaceSwitch({
  mode,
  productIntent = "both",
  customerAppEnabled = false,
  onSwitched,
}: UseWorkspaceSwitchOptions) {
  const [pending, setPending] = useState(false);

  const switchTo = useCallback(
    (next: WorkspaceId) => {
      if (pending) return;

      const workspace = getWorkspace(next);
      const path = currentPathname();

      // Same workspace already selected — recover if URL is on another product's routes.
      if (next === mode) {
        if (!pathMatchesWorkspace(path, next)) {
          hardNavigate(workspace.href);
        }
        return;
      }

      if (!canAccessWorkspace(next, { productIntent, customerAppEnabled })) {
        if (next === "customer_app") {
          notify.error(
            "App dashboard not enabled yet. Ask Beautora Super Admin (Platform → Customer apps)."
          );
        } else {
          notify.error("This product is not enabled for your workspace.");
        }
        return;
      }

      if (!confirmLeaveIfUnsaved()) return;

      void (async () => {
        setPending(true);
        try {
          const res = await setAppMode(next);
          if (res.error) {
            notify.error(res.error);
            setPending(false);
            return;
          }
          notify.success(`Switched to ${workspace.name}.`);
          onSwitched?.();
          hardNavigate(workspace.href);
          // Leave pending true — full navigation unloads this page.
        } catch {
          notify.error("Could not switch workspace. Try again.");
          setPending(false);
        }
      })();
    },
    [mode, pending, productIntent, customerAppEnabled, onSwitched]
  );

  return { pending, switchTo };
}
