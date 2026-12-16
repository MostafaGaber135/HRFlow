// A refused connection must never be logged as an empty line, and an address never with its password.
import { describe, expect, it } from 'vitest';
import { describeConnectionError, hostOf } from './connection-error.js';

describe('describeConnectionError', () => {
  it('keeps a normal message', () => {
    expect(describeConnectionError(new Error('Invalid login'))).toBe('Invalid login');
  });

  it('looks inside an AggregateError without a message', () => {
    const error = new AggregateError([
      new Error('connect ECONNREFUSED ::1:6379'),
      new Error('connect ECONNREFUSED 127.0.0.1:6379'),
    ]);
    expect(describeConnectionError(error)).toBe(
      'connect ECONNREFUSED ::1:6379; connect ECONNREFUSED 127.0.0.1:6379',
    );
  });

  it('falls back to the code, then to the kind of error', () => {
    expect(describeConnectionError(Object.assign(new Error(), { code: 'ETIMEDOUT' }))).toBe(
      'ETIMEDOUT',
    );
    expect(describeConnectionError(new TypeError())).toBe('TypeError');
  });
});

describe('hostOf', () => {
  it('leaves out the user name and password', () => {
    expect(hostOf('smtps://user:secret@mail.example.com:465')).toBe('mail.example.com:465');
  });
});
