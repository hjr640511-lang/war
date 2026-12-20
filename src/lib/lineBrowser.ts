export function isLineBrowser(userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return /\bLine\//i.test(userAgent);
}

export function lineExternalBrowserUrl(href = typeof window === 'undefined' ? '' : window.location.href): string {
  const url = new URL(href);
  url.searchParams.set('openExternalBrowser', '1');
  return url.toString();
}

export function openGameOutsideLine(): void {
  window.location.assign(lineExternalBrowserUrl());
}
