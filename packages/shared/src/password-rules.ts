// The rules every new password must meet. The server refuses a password that misses one, and the web shows the
// same list as a checklist with a strength bar, so the two can never disagree.

/** "8 أحرف على الأقل / At least 8 characters" in the sign-up design; spaces at the ends do not count. */
export const PASSWORD_MIN_LENGTH = 8;

export const PASSWORD_RULES = ['length', 'lowercase', 'uppercase', 'digit', 'symbol'] as const;
export type PasswordRule = (typeof PASSWORD_RULES)[number];

const RULE_TESTS: Record<PasswordRule, (password: string) => boolean> = {
  length: (password) => password.trim().length >= PASSWORD_MIN_LENGTH,
  lowercase: (password) => /\p{Ll}/u.test(password),
  uppercase: (password) => /\p{Lu}/u.test(password),
  digit: (password) => /\p{Nd}/u.test(password),
  symbol: (password) => /[^\p{L}\p{Nd}\s]/u.test(password),
};

export function meetsPasswordRule(password: string, rule: PasswordRule): boolean {
  return RULE_TESTS[rule](password);
}

export function unmetPasswordRules(password: string): PasswordRule[] {
  return PASSWORD_RULES.filter((rule) => !RULE_TESTS[rule](password));
}

export type PasswordStrength = 'empty' | 'weak' | 'fair' | 'good' | 'strong';

/** Weak until most rules are met; strong only when all are met and the password is longer than the minimum. */
export function passwordStrength(password: string): PasswordStrength {
  if (password.length === 0) return 'empty';
  const met = PASSWORD_RULES.length - unmetPasswordRules(password).length;
  if (met <= 2) return 'weak';
  if (met < PASSWORD_RULES.length) return 'fair';
  return password.trim().length >= PASSWORD_MIN_LENGTH + 4 ? 'strong' : 'good';
}
