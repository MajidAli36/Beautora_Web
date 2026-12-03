import { NextResponse, type NextRequest } from "next/server";
import {
  applyCustomerApiCors,
  customerApiPreflight,
} from "@/lib/customer-apps/cors";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  // Belt-and-suspenders with matcher exclude — never buffer multipart media bodies.
  if (request.nextUrl.pathname === "/api/customer-app/media") {
    return NextResponse.next();
  }

  // Expo web (e.g. :8081) → Next API (:3000) needs CORS + OPTIONS preflight.
  if (request.nextUrl.pathname.startsWith("/api/customer")) {
    if (request.method === "OPTIONS") {
      return customerApiPreflight(request);
    }
    const response = NextResponse.next();
    return applyCustomerApiCors(response, request);
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Skip static assets AND customer-app media uploads.
     * Middleware buffers request bodies (proxyClientMaxBodySize); buffering
     * multipart image uploads was corrupting ~2MB files and surfacing a false
     * "image must be 5 MB or smaller" error after formData() failed.
     */
    "/((?!_next/static|_next/image|favicon.ico|api/customer-app/media|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
