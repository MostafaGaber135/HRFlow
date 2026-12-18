// What each leave type is, independent of any company: where its days come from, how they are counted, whether a
// document is needed, and the article it is based on. Company-specific numbers live in the leave policy.
import type { LeaveTypeKey } from './domain.js';

/** Where a type's days are taken from. */
export type LeaveSource =
  /** The annual balance (annual leave itself, and casual leave under Art. 128). */
  | 'annual'
  /** Its own limit per request or per service, never the annual balance. */
  | 'own'
  /** No limit in HRFlow: set by a doctor (sick) or unpaid. */
  | 'none';

export interface LeaveTypeFacts {
  source: LeaveSource;
  /** Calendar days (maternity, Hajj) or working days, skipping the weekend and official holidays. */
  counts: 'working' | 'calendar';
  paid: boolean;
  /** A document must come with the request: a medical certificate, or proof of the exam. */
  requiresDocument: boolean;
  /** Article of Law 14 of 2025 the rules come from; null for unpaid leave, which the law does not regulate. */
  article: string | null;
}

export const LEAVE_CATALOGUE: Record<LeaveTypeKey, LeaveTypeFacts> = {
  annual: {
    source: 'annual',
    counts: 'working',
    paid: true,
    requiresDocument: false,
    article: '124',
  },
  casual: {
    source: 'annual',
    counts: 'working',
    paid: true,
    requiresDocument: false,
    article: '128',
  },
  sick: { source: 'none', counts: 'working', paid: true, requiresDocument: true, article: '131' },
  maternity: {
    source: 'own',
    counts: 'calendar',
    paid: true,
    requiresDocument: true,
    article: '54',
  },
  childbirth: {
    source: 'own',
    counts: 'working',
    paid: true,
    requiresDocument: false,
    article: '128',
  },
  exam: { source: 'own', counts: 'working', paid: true, requiresDocument: true, article: '126' },
  hajj: { source: 'own', counts: 'calendar', paid: true, requiresDocument: false, article: '130' },
  unpaid: {
    source: 'none',
    counts: 'working',
    paid: false,
    requiresDocument: false,
    article: null,
  },
};

/** Types whose request must come with a document. */
export const DOCUMENT_REQUIRED_TYPES = (Object.keys(LEAVE_CATALOGUE) as LeaveTypeKey[]).filter(
  (key) => LEAVE_CATALOGUE[key].requiresDocument,
);
