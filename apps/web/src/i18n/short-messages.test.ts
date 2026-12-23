// Short messages carry no full stop, in both languages: "Saved", not "Saved." Sentences long enough to be read as
// text, and texts of two sentences or more, keep theirs.
import { expect, it } from 'vitest';
import { resources } from './index';

const SHORT = 80;
const TWO_SENTENCES = /[.!?؟][\s»"]/;

type Copy = { readonly [key: string]: string | Copy | readonly Copy[] };

function flatten(copy: Copy, path = ''): [string, string][] {
  return Object.entries(copy).flatMap(([key, value]): [string, string][] =>
    typeof value === 'string' ? [[path + key, value]] : flatten(value as Copy, `${path}${key}.`),
  );
}

it.each(['en', 'ar'] as const)('short messages do not end with a full stop (%s)', (locale) => {
  const stopped = flatten(resources[locale]).filter(([, text]) => {
    const body = text.slice(0, -1);
    return /[^.]\.$/.test(text) && body.length <= SHORT && !TWO_SENTENCES.test(body);
  });
  expect(stopped).toEqual([]);
});
