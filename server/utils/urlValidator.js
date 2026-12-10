const MAX_URL_LENGTH = 2048;

/**
 * Validates that a URL string uses strictly http: or https: protocol.
 * Rejects javascript:, vbscript:, data:, protocol-relative //, etc.
 */
function isSafeHttpUrl(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Sanitizes an optional external URL field.
 * Returns '' if empty/null/undefined; throws a 400 Error if non-empty and unsafe.
 */
function sanitizeOptionalHttpUrl(raw, fieldName = 'URL') {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') {
    const err = new Error(`Invalid ${fieldName}: must be a string`);
    err.statusCode = 400;
    throw err;
  }
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (!isSafeHttpUrl(trimmed)) {
    const err = new Error(`Invalid ${fieldName}: must start with http:// or https://`);
    err.statusCode = 400;
    throw err;
  }
  return trimmed;
}

/**
 * Server-side defense-in-depth HTML sanitizer for imported GATE questions/explanations.
 * Strips dangerous executable tags, inline event handlers, and dangerous URL schemes.
 * Frontend still runs DOMPurify before rendering.
 */
function stripDangerousHtml(html) {
  if (typeof html !== 'string') return '';
  return html
    // Remove script, style, iframe, object, embed, form, applet, svg, math tags & contents
    .replace(/<(script|style|iframe|object|embed|form|applet|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|form|applet|svg|math|base|meta|link)\b[^>]*\/?>/gi, '')
    // Remove inline event handlers even when preceded by `/` (e.g. <img/onerror=...>)
    .replace(/[\s/]+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, ' ')
    // Neutralize javascript:, vbscript:, and data:text/html URIs in href/src/action/xlink:href
    .replace(
      /\b(href|src|action|formaction|xlink:href)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*\2/gi,
      '$1=$2#$2'
    )
    .replace(
      /\b(href|src|action|formaction|xlink:href)\s*=\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^\s>]*/gi,
      '$1="#"'
    );
}

/**
 * Safely coerces a query/body parameter to a string (guards against Express 5 array values).
 */
function asSafeString(val, fallback = '') {
  if (typeof val === 'string') return val;
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0];
  return fallback;
}

module.exports = {
  isSafeHttpUrl,
  sanitizeOptionalHttpUrl,
  stripDangerousHtml,
  asSafeString,
};
