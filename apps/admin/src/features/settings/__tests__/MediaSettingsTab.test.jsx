import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/features/auth/store';
import { json, mockFetch } from '@/test/fetchMock';
import { SettingsPage } from '../pages/SettingsPage';

function setup({ editable = true } = {}) {
  useAuthStore.setState({
    status: 'authenticated',
    accessToken: 't',
    profile: { name: 'Admin' },
    access: { permissions: ['settings.view', ...(editable ? ['settings.general'] : [])] },
  });
  const settings = [
    { key: 'media.webpQuality', group: 'general', value: 82, editable },
    { key: 'media.maxUploadMb', group: 'general', value: 10, editable },
    { key: 'media.maxDimension', group: 'general', value: 2560, editable },
  ];
  const mock = mockFetch({
    'GET /api/v1/settings': json(200, { data: settings }),
    'PATCH /api/v1/settings': json(200, { data: settings }),
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={['/settings?tab=media']}>
        <SettingsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return mock;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Settings → Images', () => {
  it('explains WebP optimization and saves the selected quality', async () => {
    const user = userEvent.setup();
    const mock = setup();
    const quality = await screen.findByLabelText('WebP image quality');
    expect(quality).toHaveValue('82');
    expect(screen.getByText('Optimized WebP')).toBeInTheDocument();
    expect(screen.getByText('Removed automatically')).toBeInTheDocument();

    fireEvent.change(quality, { target: { value: '70' } });
    expect(screen.getByText('70%')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save image settings' }));
    await waitFor(() => expect(mock.count('PATCH /api/v1/settings')).toBe(1));
    const sent = JSON.parse(
      mock.calls.find((call) => call.key === 'PATCH /api/v1/settings').init.body,
    );
    expect(sent).toEqual({ changes: [{ key: 'media.webpQuality', value: 70 }] });
  });

  it('keeps the quality visible but disabled for read-only staff', async () => {
    setup({ editable: false });
    expect(await screen.findByLabelText('WebP image quality')).toBeDisabled();
    expect(
      screen.getByText('You can view these settings but not change them.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save image settings' })).toBeNull();
  });
});
