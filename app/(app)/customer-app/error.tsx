"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function CustomerAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[customer-app]", error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Customer app could not load</h1>
      <p className="text-sm text-muted-foreground">
        {error.message ||
          "Something went wrong opening this workspace. You can retry or switch to Salon POS."}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" onClick={() => reset()}>
          Try again
        </Button>
        <Button variant="outline" render={<Link href="/dashboard" />}>
          Open Salon POS
        </Button>
      </div>
    </div>
  );
}
