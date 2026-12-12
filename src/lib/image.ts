/**
 * Build smaller, browser-friendly Cloudinary image URLs.
 * External image URLs are returned unchanged.
 */
export function cloudinaryImageUrl(url: string, width: number): string {
  if (!url) return url;

  try {
    const parsed = new URL(url);
    if (!parsed.hostname.endsWith("cloudinary.com")) return url;

    const marker = "/image/upload/";
    const index = parsed.pathname.indexOf(marker);
    if (index === -1) return url;

    const transform = `f_auto,q_auto:good,w_${Math.max(1, Math.round(width))},c_limit`;
    parsed.pathname =
      parsed.pathname.slice(0, index + marker.length) +
      transform +
      "/" +
      parsed.pathname.slice(index + marker.length);

    return parsed.toString();
  } catch {
    return url;
  }
}

export function cloudinaryImageSrcSet(url: string, widths: number[]): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.endsWith("cloudinary.com") || !parsed.pathname.includes("/image/upload/")) {
      return undefined;
    }
    return widths
      .map((width) => `${cloudinaryImageUrl(url, width)} ${width}w`)
      .join(", ");
  } catch {
    return undefined;
  }
}
