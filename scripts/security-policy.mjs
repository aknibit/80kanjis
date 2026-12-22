import { createHash } from 'node:crypto';

export function contentSecurityPolicy(html, config) {
  const hashes = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((match) => "'sha256-" + createHash('sha256').update(match[1]).digest('base64') + "'");
  return [
    "default-src 'none'", "script-src 'self' " + hashes.join(' '),
    "style-src 'self'", "font-src 'self'", "img-src 'self' https://*.googleusercontent.com",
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
