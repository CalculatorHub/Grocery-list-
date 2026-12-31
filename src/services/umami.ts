/**
 * Optional Umami analytics integration.
 * Activates only when VITE_UMAMI_SCRIPT_URL and VITE_UMAMI_WEBSITE_ID are configured.
 */
declare global {
  interface Window {
    umami?: {
      track: (eventName: string, data?: Record<string, unknown>) => void;
    };
  }
}

export function initUmami(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const scriptUrl = (import.meta.env.VITE_UMAMI_SCRIPT_URL || '').trim();
  const websiteId = (import.meta.env.VITE_UMAMI_WEBSITE_ID || '').trim();
  if (!scriptUrl || !websiteId) return;
  if (document.querySelector('script[data-umami-managed="true"]')) return;

  const script = document.createElement('script');
  script.defer = true;
  script.src = scriptUrl;
  script.setAttribute('data-website-id', websiteId);
  script.setAttribute('data-umami-managed', 'true');
  document.head.appendChild(script);
}

export function trackUmamiEvent(
  eventName: string,
  data?: Record<string, unknown>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.umami?.track(eventName, data);
  } catch {
    // non-fatal analytics failure
  }
}
