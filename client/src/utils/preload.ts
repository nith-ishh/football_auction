const preloadedUrls = new Set<string>();

/**
 * Eagerly warms the browser cache for active lot photos, upcoming players,
 * and participating club crests without duplicate network requests.
 */
export function preloadImages(urls: Array<string | null | undefined>): void {
  if (typeof window === 'undefined') return;
  for (const raw of urls) {
    if (!raw || preloadedUrls.has(raw)) continue;
    preloadedUrls.add(raw);
    const img = new Image();
    img.decoding = 'async';
    img.src = raw;
  }
}
