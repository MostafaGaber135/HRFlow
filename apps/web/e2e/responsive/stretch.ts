// The sample answers of the mocked server made hard to fit: very long names, large amounts and long lists, or nothing.
const LONG = {
  ar: ' عبد الرحمن بن عبد العزيز المنصوري الشناوي',
  en: ' Abdelrahman Abdelaziz El-Mansoury Elshennawy',
};
const ROWS = new Set(['items', 'rows', 'payslips', 'runs', 'people', 'departmentSummary']);
/** 98,765,432.10 EGP. */
const LARGE_AMOUNT = 9_876_543_210;
const COPIES = 6;
/** The three roles have fixed names, so nobody can type a long one. */
const FIXED_NAMES = new Set(['role', 'roles']);
const LAST_DIGITS = /[0-9a-f]{4}$/;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function copies(rows: unknown[]): unknown[] {
  return Array.from({ length: COPIES }, (_, copy) =>
    rows.map((row) => {
      if (copy === 0 || !isObject(row) || typeof row.id !== 'string') return row;
      return {
        ...row,
        id: row.id.replace(LAST_DIGITS, `f${String(copy)}$&`.slice(0, 2) + row.id.slice(-2)),
      };
    }),
  ).flat();
}

export function stretched(value: unknown, key = ''): unknown {
  if (FIXED_NAMES.has(key)) return value;
  if (Array.isArray(value)) {
    const rows = value.map((item) => stretched(item));
    return ROWS.has(key) ? copies(rows) : rows;
  }
  if (typeof value === 'number' && key.endsWith('Piasters') && value !== 0)
    return Math.sign(value) * LARGE_AMOUNT;
  if (!isObject(value)) return value;
  if ('payrollEditable' in value) return value;
  if (typeof value.ar === 'string' && typeof value.en === 'string')
    return { ar: value.ar + LONG.ar, en: value.en + LONG.en };
  return Object.fromEntries(
    Object.entries(value).map(([name, item]) => [name, stretched(item, name)]),
  );
}

export function emptied(value: unknown, key = ''): unknown {
  if (Array.isArray(value)) return ROWS.has(key) ? [] : value;
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([name, item]) => [name, emptied(item, name)]),
  );
}
