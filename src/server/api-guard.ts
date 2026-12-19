import "server-only";

/** Same-origin check for state-changing API calls (defence in depth on top of SameSite cookies). */
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

/** Rejects oversized bodies before reading them. Multipart adds a little overhead. */
export function bodyTooLarge(request: Request, maxFileBytes: number) {
  const len = Number(request.headers.get("content-length") ?? "0");
  return len > maxFileBytes + 64_000;
}
