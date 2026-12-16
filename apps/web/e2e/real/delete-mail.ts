// After the end-to-end tests: deletes their messages from the shared Mailpit and leaves every other one alone.
// All of them come from, or go to, the made-up domain e2e.test.
import { MAILPIT_URL } from './support';

const OURS = ['from:e2e.test', 'to:e2e.test'];

export default async function deleteMail(): Promise<void> {
  for (const query of OURS)
    await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(query)}`, {
      method: 'DELETE',
    });
}
