// Multipart settings for the one route that accepts a file: a single attachment of at most 5 MB held in
// memory, and only the few short text fields of the leave form. Anything more is refused while it streams in.
import { FileInterceptor } from '@nestjs/platform-express';
import { ATTACHMENT_FIELD, ATTACHMENT_MAX_BYTES, MAX_LEAVE_REASON_LENGTH } from '@hrflow/shared';

const FORM_FIELDS = 5;
const MAX_UTF8_BYTES_PER_CHARACTER = 4;

export const LeaveAttachmentInterceptor = FileInterceptor(ATTACHMENT_FIELD, {
  /** Browsers send file names as UTF-8; without this Arabic names arrive garbled. */
  defParamCharset: 'utf8',
  limits: {
    files: 1,
    fileSize: ATTACHMENT_MAX_BYTES,
    fields: FORM_FIELDS,
    parts: FORM_FIELDS + 1,
    fieldSize: MAX_LEAVE_REASON_LENGTH * MAX_UTF8_BYTES_PER_CHARACTER,
  },
});
