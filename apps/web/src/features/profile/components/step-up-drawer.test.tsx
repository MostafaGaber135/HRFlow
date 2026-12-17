// The step-up drawer: the password only asks for a code; the change happens only with the code from the e-mail.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/app/providers/locale-provider';
import { StepUpDrawer } from './step-up-drawer';

const CHALLENGE = { challengeId: '00000000-0000-4000-8000-000000000001', resendInSeconds: 60 };
const apiRequest = vi.fn();
vi.mock('@/lib/api-client', async (original) => ({
  ...(await original<typeof import('@/lib/api-client')>()),
  apiRequest: (...args: unknown[]) => apiRequest(...args) as unknown,
}));

beforeEach(() => {
  apiRequest.mockImplementation((path: string) =>
    Promise.resolve(path === '/auth/code-mail' ? { mail: 'sent' } : CHALLENGE),
  );
});
afterEach(() => {
  cleanup();
  apiRequest.mockReset();
});

function renderDrawer(perform: (proof: unknown) => Promise<unknown>) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LocaleProvider initialLocale="en">
        <StepUpDrawer
          action="sign_out_others"
          title="Sign out of other devices"
          perform={perform}
          onClose={() => undefined}
        />
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

it('asks for a code with the password, then performs the change with the code only', async () => {
  const perform = vi.fn(() => Promise.resolve());
  renderDrawer(perform);
  fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
  expect(await screen.findByText('Enter your password.')).toBeInTheDocument();
  expect(apiRequest).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'my-pass' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
  await screen.findByText(/We sent a 6-digit code to your account's email address/);
  expect(apiRequest).toHaveBeenCalledWith(
    '/auth/step-up',
    expect.objectContaining({
      method: 'POST',
      body: { action: 'sign_out_others', currentPassword: 'my-pass', locale: 'en' },
    }),
  );
  expect(perform).not.toHaveBeenCalled();

  const boxes = screen.getAllByRole('textbox');
  fireEvent.change(boxes[0] as HTMLElement, { target: { value: '482913' } });
  await waitFor(() => {
    expect(perform).toHaveBeenCalledWith({ challengeId: CHALLENGE.challengeId, code: '482913' });
  });
});
