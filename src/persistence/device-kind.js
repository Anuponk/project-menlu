// Coarse observation only; never send UA, screen dimensions or hardware identifiers.
// A desktop-style iPad or touch-capable ambiguous computer is not proof of a computer.
export function observedDeviceKind(nav = {}, native = false) {
  if (native) return 'mobile';
  const ua = String(nav.userAgent || '');
  const platform = String(nav.userAgentData?.platform || '');
  if (/android|ios/i.test(platform) || /Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return 'mobile';
  if (/Macintosh/i.test(ua) && nav.maxTouchPoints > 1) return 'mobile';
  if (nav.maxTouchPoints > 0) return 'unknown';
  if (nav.maxTouchPoints === 0 && (/^(Windows|macOS|Linux|Chrome OS)$/i.test(platform) ||
    /Windows NT|Macintosh|X11.*Linux|CrOS/i.test(ua))) return 'computer';
  return 'unknown';
}
