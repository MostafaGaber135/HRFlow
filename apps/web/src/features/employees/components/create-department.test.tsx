// "Create department" in an empty department list: only for people who manage the company (co.set); it sends both
// names and hands back the new department's id.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/app/providers/locale-provider';
import { CreateDepartment } from './create-department';

const can = vi.fn<(permission: string) => boolean>();
vi.mock('@/features/authorization/can', () => ({
  useCan: (permission: string) => can(permission),
}));
const apiRequest = vi.fn();
vi.mock('@/lib/api-client', async (original) => ({
  ...(await original<typeof import('@/lib/api-client')>()),
  apiRequest: (...args: unknown[]) => apiRequest(...args) as unknown,
}));

afterEach(() => {
  cleanup();
  can.mockReset();
  apiRequest.mockReset();
});

function renderIt(onCreated = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LocaleProvider initialLocale="en">
        <CreateDepartment onCreated={onCreated} />
      </LocaleProvider>
    </QueryClientProvider>,
  );
  return onCreated;
}

it('is not offered without the company-settings permission', () => {
  can.mockReturnValue(false);
  renderIt();
  expect(can).toHaveBeenCalledWith('co.set');
  expect(screen.queryByRole('button', { name: 'Create department' })).not.toBeInTheDocument();
});

it('needs the Arabic name, then sends both names and picks the new department', async () => {
  can.mockReturnValue(true);
  apiRequest.mockResolvedValue({ id: 'd-1', name: { ar: 'الجودة', en: 'Quality' } });
  const onCreated = renderIt();
  fireEvent.click(screen.getByRole('button', { name: 'Create department' }));
  const save = screen.getByRole('button', { name: 'Create department' });
  expect(save).toBeDisabled();
  fireEvent.change(screen.getByRole('textbox', { name: 'Name in Arabic' }), {
    target: { value: 'الجودة' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: 'Name in English' }), {
    target: { value: 'Quality' },
  });
  fireEvent.click(save);
  await waitFor(() => {
    expect(onCreated).toHaveBeenCalledWith('d-1');
  });
  expect(apiRequest).toHaveBeenCalledWith(
    '/departments',
    expect.objectContaining({ method: 'POST', body: { nameAr: 'الجودة', nameEn: 'Quality' } }),
  );
});
