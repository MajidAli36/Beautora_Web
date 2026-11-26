import { NextResponse, type NextRequest } from "next/server";

const ALLOW_HEADERS = [
  "Accept",
  "Authorization",
  "Content-Type",
  "X-Beautora-App-Slug",
  "X-Requested-With",
].join(", ");

const ALLOW_METHODS = "GET, POST, PUT, PATCH, DELETE, OPTIONS";

/** Public Customer API — allow Expo web / native clients on other origins. */
export function customerApiCorsHeaders(request: Request | NextRequest): HeadersInit {
  const origin = request.headers.get("origin");
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": ALLOW_METHODS,
    "Access-Control-Allow-Headers": ALLOW_HEADERS,
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function applyCustomerApiCors<T extends NextResponse>(
  response: T,
  request: Request | NextRequest
): T {
  const headers = customerApiCorsHeaders(request);
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  return response;
}

export function customerApiPreflight(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: customerApiCorsHeaders(request),
  });
}
