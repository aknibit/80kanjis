import { createHash } from 'node:crypto';

const hashes = (html, inline) => [...html.matchAll(inline)]
  .map((match) => " 'sha256-" + createHash('sha256').update(match[1]).digest('base64') + "'").join('');

/** Inline code only runs by its hash: the script that applies the theme and the style that paints the page before the CSS. */
export function contentSecurityPolicy(html, config) {
  return [
    "default-src 'none'", "script-src 'self'" + hashes(html, /<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g),
    "style-src 'self'" + hashes(html, /<style\b[^>]*>([\s\S]*?)<\/style>/g), "font-src 'self'", "img-src 'self' https://*.googleusercontent.com",
    "media-src 'self'", "connect-src 'self' " + new URL(config.issuer).origin + ' ' + new URL(config.cognitoDomain).origin,
    "base-uri 'none'", "object-src 'none'", "form-action 'none'", "frame-src 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
}

export function secureHtml(html, config) {
  const policy = contentSecurityPolicy(html, config);
  return html.replace(/<meta charset="UTF-8"\s*\/?>/i, (charset) =>
    charset + '\n    <meta http-equiv="Content-Security-Policy" content="' + policy + '" />');
}
