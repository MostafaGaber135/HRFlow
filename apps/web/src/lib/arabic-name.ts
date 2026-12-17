// The Arabic name field only advises: a name typed without any Arabic letter gets a hint, never an error,
// because some people really write their name in Latin letters.
const ARABIC_LETTER = /[ء-يٱ-ۓۺ-ۼ]/u;

export function hasArabicLetters(text: string): boolean {
  return ARABIC_LETTER.test(text);
}

/** True when the field has something in it and none of it is an Arabic letter. */
export function needsArabicHint(text: string): boolean {
  return text.trim() !== '' && !hasArabicLetters(text);
}
