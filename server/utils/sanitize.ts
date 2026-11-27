import sanitizeHtml from 'sanitize-html';

export const ALLOWED_HTML_TAGS = [
  'h1',
  'h2',
  'h3',
  'p',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ul',
  'ol',
  'li',
  'br',
  'blockquote',
] as const;

export function sanitizeDocumentHtml(html: string): string {
  const cleaned = sanitizeHtml(html, {
    allowedTags: [...ALLOWED_HTML_TAGS],
    allowedAttributes: {},
    disallowedTagsMode: 'discard',
  }).trim();

  return cleaned.length > 0 ? cleaned : '<p></p>';
}
