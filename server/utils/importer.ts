import path from 'node:path';
import mammoth from 'mammoth';
import { marked } from 'marked';
import { HttpError } from '../middleware/error.js';
import type { SourceType } from '../types.js';
import { sanitizeDocumentHtml } from './sanitize.js';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB

const SUPPORTED_EXTENSIONS = new Set(['.txt', '.md', '.docx']);

export type ImportSourceType = Exclude<SourceType, 'created'>;

export function getImportSourceType(filename: string): ImportSourceType | null {
  const ext = path.extname(filename).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.has(ext)) {
    return null;
  }
  return ext.slice(1) as ImportSourceType;
}

export function deriveTitleFromFilename(filename: string): string {
  const base = path.basename(filename, path.extname(filename)).trim();
  const title = base.slice(0, 200).trim();
  return title.length > 0 ? title : 'Imported Document';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function plainTextToHtml(text: string): string {
  const normalized = text.replace(/\r\n?/g, '\n').trim();
  if (!normalized) {
    return '<p></p>';
  }

  const paragraphs = normalized.split(/\n{2,}/);
  return paragraphs
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export async function convertImportedFileToHtml(
  buffer: Buffer,
  sourceType: ImportSourceType,
): Promise<string> {
  if (buffer.length === 0) {
    throw new HttpError(400, 'EMPTY_FILE', 'Uploaded file is empty.');
  }

  let rawHtml: string;

  if (sourceType === 'txt') {
    rawHtml = plainTextToHtml(buffer.toString('utf8'));
  } else if (sourceType === 'md') {
    const markdown = buffer.toString('utf8');
    if (!markdown.trim()) {
      rawHtml = '<p></p>';
    } else {
      rawHtml = await marked.parse(markdown, { gfm: true, breaks: false });
    }
  } else {
    try {
      const result = await mammoth.convertToHtml({ buffer });
      rawHtml = result.value;
    } catch {
      throw new HttpError(
        400,
        'IMPORT_PARSE_ERROR',
        'Failed to parse .docx file. Ensure it is a valid Word document.',
      );
    }
  }

  return sanitizeDocumentHtml(rawHtml);
}
