export function androidViewer(asset, fallback, title) {
  const url = new URL(asset);
  if (url.protocol!=='https:') return '';
  const params = new URLSearchParams({
    file: url.href,
    mode: 'ar_only',
    enable_vertical_placement: 'true',
    resizable: 'false',
    title
  });
  return 'intent://arvr.google.com/scene-viewer/1.0?'+params+
    '#Intent;scheme=https;package=com.google.ar.core;S.browser_fallback_url='+encodeURIComponent(fallback)+';end;';
}
