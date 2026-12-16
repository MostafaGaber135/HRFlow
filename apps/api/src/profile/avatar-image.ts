// Turns an uploaded picture into ours: checks by content that it is a JPEG, PNG or WebP, then draws it again as a
// small square WebP. Nothing of the original file survives, so metadata (camera, place) and hidden data are gone.
import { AVATAR_MAX_BYTES, AVATAR_SIZE } from '@hrflow/shared';
import sharp from 'sharp';
import { ApiException } from '../common/api-exception.js';

/** Every part must match: one word in the middle of a file would also let other formats through. */
const SIGNATURES: readonly (readonly { offset: number; bytes: Buffer }[])[] = [
  [{ offset: 0, bytes: Buffer.from('ffd8ff', 'hex') }],
  [{ offset: 0, bytes: Buffer.from('89504e470d0a1a0a', 'hex') }],
  [
    { offset: 0, bytes: Buffer.from('RIFF', 'latin1') },
    { offset: 8, bytes: Buffer.from('WEBP', 'latin1') },
  ],
];
/** A tiny file can claim a huge picture; refuse it before it fills the memory. */
const MAX_PIXELS = 40_000_000;
const QUALITY = 85;

export async function toAvatar(upload: Buffer): Promise<Buffer> {
  if (upload.length > AVATAR_MAX_BYTES) throw new ApiException('PAYLOAD_TOO_LARGE');
  const known = SIGNATURES.some((parts) =>
    parts.every(({ offset, bytes }) =>
      upload.subarray(offset, offset + bytes.length).equals(bytes),
    ),
  );
  if (!known) throw new ApiException('AVATAR_INVALID');
  try {
    return await sharp(upload, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: 'cover' })
      .webp({ quality: QUALITY })
      .toBuffer();
  } catch {
    throw new ApiException('AVATAR_INVALID');
  }
}
