import { NextResponse, type NextRequest } from "next/server";
import {
  applyCustomerApiCors,
  customerApiPreflight,
} from "@/lib/customer-apps/cors";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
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
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
