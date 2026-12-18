// Leave request input and comment validation; the leave rules themselves are in leave-rules.test.ts.
import { describe, expect, it } from 'vitest';
import {
  approveLeaveSchema,
  leaveCommentSchema,
  leaveRequestInputSchema,
  rejectLeaveSchema,
  yearOf,
} from './index.js';

const input = {
  type: 'annual',
  from: '2026-12-20',
  to: '2026-12-22',
  reason: 'Family trip',
  intent: 'submit',
};
const accepts = (change: object) =>
  leaveRequestInputSchema.safeParse({ ...input, ...change }).success;

describe('leave request input', () => {
  it('needs a reason to submit but not to save a draft', () => {
    expect(accepts({})).toBe(true);
    expect(accepts({ reason: '  a ' })).toBe(false);
    expect(accepts({ reason: '', intent: 'draft' })).toBe(true);
  });
  it('reports a missing reason next to missing dates, so the form shows both at once', () => {
    const result = leaveRequestInputSchema.safeParse({ ...input, from: '', to: '', reason: '' });
    const fields = result.error?.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(expect.arrayContaining(['from', 'reason']));
  });
  it('refuses reversed, over-long and malformed ranges', () => {
    expect(accepts({ to: '2026-12-19' })).toBe(false);
    expect(accepts({ from: '2026-01-01', to: '2027-01-01' })).toBe(true);
    expect(accepts({ from: '2026-01-01', to: '2027-01-02' })).toBe(false);
    expect(accepts({ from: '2026-02-30' })).toBe(false);
  });
  it('charges the year a period starts in', () => {
    expect(yearOf('2026-12-31')).toBe(2026);
  });
});

describe('comments', () => {
  it('are optional to approve and required to reject', () => {
    expect(approveLeaveSchema.parse({})).toEqual({ comment: '' });
    expect(rejectLeaveSchema.safeParse({ comment: '   ' }).success).toBe(false);
    expect(leaveCommentSchema.safeParse({ body: 'x'.repeat(2001) }).success).toBe(false);
  });
});
