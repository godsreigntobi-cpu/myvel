/** Returns the canonical app origin used in auth and payment redirects. */
export function getSiteUrl(requestUrl?: string): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    const url = new URL(configured);
    if (url.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && url.protocol === "http:")) {
      throw new Error("NEXT_PUBLIC_SITE_URL must use HTTPS in production");
    }
    return url.origin;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("NEXT_PUBLIC_SITE_URL must be set for production auth and payment redirects");
  }
  if (requestUrl) return new URL(requestUrl).origin;
  if (typeof window !== "undefined") return window.location.origin;
  throw new Error("A request URL is required when NEXT_PUBLIC_SITE_URL is unset");
}
