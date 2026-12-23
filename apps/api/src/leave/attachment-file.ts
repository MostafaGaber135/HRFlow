// Decides whether an uploaded file is really a PDF, JPG or PNG: by its first bytes, never by the type the browser
// claims, and the extension must agree. Returns a safe display name; the stored name is generated elsewhere.
import { basename, extname } from 'node:path';
import {
  ATTACHMENT_MAX_BYTES,
  MAX_ATTACHMENT_NAME_LENGTH,
  type AttachmentMimeType,
} from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';

/** The part of multer's in-memory file the API uses. */
export interface UploadedAttachment {
  originalname: string;
  buffer: Buffer;
}

export interface CheckedAttachment {
  name: string;
  mimeType: AttachmentMimeType;
  content: Buffer;
}

interface FileSignature {
  mimeType: AttachmentMimeType;
  bytes: Buffer;
  extensions: readonly string[];
}

const SIGNATURES: readonly FileSignature[] = [
  { mimeType: 'application/pdf', bytes: Buffer.from('%PDF-', 'latin1'), extensions: ['.pdf'] },
  { mimeType: 'image/jpeg', bytes: Buffer.from('ffd8ff', 'hex'), extensions: ['.jpg', '.jpeg'] },
  { mimeType: 'image/png', bytes: Buffer.from('89504e470d0a1a0a', 'hex'), extensions: ['.png'] },
];

/** Control and bidirectional-override characters can disguise a name ("gpj.exe" shown as "exe.jpg"). */
const UNSAFE_NAME_CHARACTERS = /[\p{Cc}\p{Cf}"\\/]/gu;

function displayName(originalName: string, extension: string): string {
  const stem = basename(originalName, extname(originalName)).replace(UNSAFE_NAME_CHARACTERS, '');
  // Cut by characters, not UTF-16 units: half an emoji would break the download header.
  const kept = Array.from(stem.trim()).slice(0, MAX_ATTACHMENT_NAME_LENGTH - extension.length);
  return `${kept.join('') || 'attachment'}${extension}`;
}

export function checkAttachment(file: UploadedAttachment): CheckedAttachment {
  if (file.buffer.length > ATTACHMENT_MAX_BYTES) throw new ApiException('PAYLOAD_TOO_LARGE');
  const extension = extname(file.originalname).toLowerCase();
  const match = SIGNATURES.find(({ bytes }) => file.buffer.subarray(0, bytes.length).equals(bytes));
  if (!SIGNATURES.some(({ extensions }) => extensions.includes(extension)))
    throw new ApiException('ATTACHMENT_INVALID');
  if (!match?.extensions.includes(extension)) throw new ApiException('ATTACHMENT_MISMATCH');
  return {
    name: displayName(file.originalname, extension),
    mimeType: match.mimeType,
    content: file.buffer,
  };
}
