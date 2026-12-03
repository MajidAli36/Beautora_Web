import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getActiveOrganization } from "@/lib/auth/organization";
import { hasMinimumRole } from "@/lib/permissions/roles";
import { getCustomerAppByOrg } from "@/lib/customer-apps/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KINDS = [
  "product",
  "deal",
  "reel-poster",
  "reel-video",
  "leaderboard-reward",
] as const;

function asNamedFile(file: Blob, kind: string): File {
  if (file instanceof File && file.name?.trim()) return file;
  const fallback =
    kind === "reel-video" ? `upload-${kind}.mp4` : `upload-${kind}.jpg`;
  const name =
    file instanceof File && file.name?.trim() ? file.name : fallback;
  return new File([file], name, {
    type: file.type || "application/octet-stream",
  });
}

/**
 * Upload customer-app media via fetch (not a Server Action).
 * Avoids Next.js server-action RSC refresh that was kicking users out of
 * /customer-app (looked like a crash / logout) right after image pick.
 * Same path for product + deal + reels — kind only selects the storage folder.
 */
export async function POST(request: Request) {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const org = await getActiveOrganization();
    if (!org) {
      return NextResponse.json(
        { error: "No organization membership found" },
        { status: 403 }
      );
    }
    if (!hasMinimumRole(org.role, "ADMIN")) {
      return NextResponse.json(
        { error: "Only salon owners/admins can manage the customer app" },
        { status: 403 }
      );
    }

    const app = await getCustomerAppByOrg(org.organizationId);
    if (!app) {
      return NextResponse.json(
        { error: "Customer app is not enabled. Ask Super Admin to enable it." },
        { status: 403 }
      );
    }
    if (app.status === "deactivated" || app.status === "suspended") {
      return NextResponse.json(
        { error: `App is ${app.status}. Contact Super Admin.` },
        { status: 403 }
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch (parseErr) {
      console.error("[customer-app/media] formData parse failed", parseErr);
      return NextResponse.json(
        {
          error:
            "Could not read the upload. Try JPEG/PNG/WebP again (avoid HEIC). If it keeps failing, restart the app server.",
        },
        { status: 400 }
      );
    }

    const kindRaw = String(formData.get("kind") || "");
    const file = formData.get("file");

    if (!KINDS.includes(kindRaw as (typeof KINDS)[number])) {
      return NextResponse.json({ error: "Invalid media kind." }, { status: 400 });
    }

    if (!(file instanceof Blob) || file.size <= 0) {
      return NextResponse.json(
        { error: "Choose an image or video file to upload." },
        { status: 400 }
      );
    }

    const namedFile = asNamedFile(file, kindRaw);
    const { uploadCustomerAppMediaFile } = await import(
      "@/lib/storage/customer-app-media"
    );
    const res = await uploadCustomerAppMediaFile({
      organizationId: org.organizationId,
      customerAppId: app.id,
      kind: kindRaw as (typeof KINDS)[number],
      file: namedFile,
    });

    if (res.error || !res.data) {
      return NextResponse.json(
        { error: res.error || "Upload failed" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      path: res.data.path,
      url: res.data.url,
    });
  } catch (e) {
    console.error("[customer-app/media]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Upload failed" },
      { status: 500 }
    );
  }
}
