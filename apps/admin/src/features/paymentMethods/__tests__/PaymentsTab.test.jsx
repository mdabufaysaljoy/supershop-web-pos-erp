import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/features/auth/store';
import { SettingsPage } from '@/features/settings/pages/SettingsPage';
import { json, mockFetch } from '@/test/fetchMock';

const method = (overrides) => ({
  id: 'method',
  key: 'method',
  type: 'offline',
  channels: ['pos'],
  label: { en: 'Method' },
  instructions: { en: '' },
  enabled: true,
  position: 0,
  fee: { fixed: 0, bps: 0 },
  minTotal: null,
  maxTotal: null,
  builtIn: false,
  ...overrides,
});

const METHODS = [
  method({
    id: 'm1',
    key: 'cash',
    type: 'cash',
    label: { en: 'Cash' },
    builtIn: true,
  }),
  method({
    id: 'm2',
    key: 'mada-terminal',
    label: { en: 'Mada terminal' },
    position: 1,
  }),
  method({
    id: 'm3',
    key: 'cod',
    type: 'cod',
    channels: ['online'],
    label: { en: 'Cash payment on delivery' },
    instructions: { en: 'Pay the courier.' },
    position: 2,
    builtIn: true,
  }),
  method({
    id: 'm4',
    key: 'card',
    type: 'gateway',
    channels: ['online'],
    label: { en: 'Card, Mada or Apple Pay' },
    enabled: false,
    position: 3,
    builtIn: true,
  }),
];

const SETTINGS = [
  { key: 'payments.gateway', group: 'payments', value: 'moyasar', editable: true },
  {
    key: 'payments.moyasar.secretKey',
    group: 'payments',
    value: { isSet: true, masked: 'sk_t…1234' },
    secret: true,
  },
  {
    key: 'payments.moyasar.webhookSecret',
    group: 'payments',
    value: { isSet: false, masked: '' },
    secret: true,
  },
];

const bodyOf = (mock, key) =>
  JSON.parse(mock.calls.filter((call) => call.key === key).at(-1).init.body);

function setup(permissions, extraRoutes = {}, path = '/settings?tab=payments') {
  useAuthStore.setState({
    status: 'authenticated',
    accessToken: 't',
    profile: { name: 'A' },
    access: { permissions },
  });
  const mock = mockFetch({
    'GET /api/v1/payment-methods': json(200, { data: METHODS }),
    'GET /api/v1/settings': json(200, { data: SETTINGS }),
    ...extraRoutes,
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[path]}>
        <SettingsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return mock;
}

beforeEach(() => vi.useRealTimers());
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Settings → Payments', () => {
  it('removes Store details and sends its old URL to the Payments page', async () => {
    setup(['settings.view', 'settings.payments'], {}, '/settings?tab=store');
    expect(
      await screen.findByRole('heading', { name: 'Point of sale methods' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Store details' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Payments' })).toHaveAttribute('aria-selected', 'true');
  });

  it('keeps POS methods and selectable online methods in separate sections', async () => {
    setup(['settings.view', 'settings.payments']);
    await screen.findByText('Cash');
    const pos = screen
      .getByRole('heading', { name: 'Point of sale methods' })
      .closest('[data-slot="card"]');
    const online = screen
      .getByRole('heading', { name: 'Online checkout methods' })
      .closest('[data-slot="card"]');

    expect(within(pos).getByText('Cash')).toBeInTheDocument();
    expect(within(pos).getByText('Mada terminal')).toBeInTheDocument();
    expect(within(pos).queryByText('Cash payment on delivery')).toBeNull();
    expect(within(online).getByText('Cash payment on delivery')).toBeInTheDocument();
    expect(within(online).getByText('Card, Mada or Apple Pay')).toBeInTheDocument();
    expect(within(online).queryByText('Mada terminal')).toBeNull();
  });

  it('adds a custom POS method from its name only', async () => {
    const user = userEvent.setup();
    const mock = setup(['settings.view', 'settings.payments'], {
      'POST /api/v1/payment-methods': ({ init }) =>
        json(201, { data: method({ id: 'm5', ...JSON.parse(init.body) }) }),
    });
    await user.type(await screen.findByLabelText('Add a POS payment method'), 'Gift voucher');
    await user.click(screen.getByRole('button', { name: 'Add to POS' }));
    await waitFor(() => expect(mock.count('POST /api/v1/payment-methods')).toBe(1));
    expect(bodyOf(mock, 'POST /api/v1/payment-methods')).toEqual({
      key: 'gift-voucher',
      label: 'Gift voucher',
      type: 'offline',
    });
  });

  it('removes a custom POS method while built-ins stay protected', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const mock = setup(['settings.view', 'settings.payments'], {
      'DELETE /api/v1/payment-methods/m2': json(204),
    });
    const row = (await screen.findByText('Mada terminal')).closest('li');
    await user.click(within(row).getByRole('button', { name: 'Remove Mada terminal' }));
    await waitFor(() => expect(mock.count('DELETE /api/v1/payment-methods/m2')).toBe(1));

    const cash = screen.getByText('Cash').closest('li');
    expect(within(cash).queryByRole('button', { name: 'Remove Cash' })).toBeNull();
  });

  it('turns an online method on independently', async () => {
    const user = userEvent.setup();
    const mock = setup(['settings.view', 'settings.payments'], {
      'PATCH /api/v1/payment-methods/m4': ({ init }) =>
        json(200, { data: { ...METHODS[3], ...JSON.parse(init.body) } }),
    });
    const card = (await screen.findByText('Card, Mada or Apple Pay')).closest('li');
    await user.click(within(card).getByRole('checkbox', { name: 'Offer online' }));
    await waitFor(() => expect(mock.count('PATCH /api/v1/payment-methods/m4')).toBe(1));
    expect(bodyOf(mock, 'PATCH /api/v1/payment-methods/m4')).toEqual({ enabled: true });
  });

  it('keeps advanced checkout fees and limits behind Edit', async () => {
    const user = userEvent.setup();
    const mock = setup(['settings.view', 'settings.payments'], {
      'PATCH /api/v1/payment-methods/m3': ({ init }) =>
        json(200, { data: { ...METHODS[2], ...JSON.parse(init.body) } }),
    });
    const row = (await screen.findByText('Cash payment on delivery')).closest('li');
    expect(within(row).queryByLabelText('Fixed fee')).toBeNull();
    await user.click(within(row).getByRole('button', { name: 'Edit' }));
    await user.clear(within(row).getByLabelText('Fixed fee'));
    await user.type(within(row).getByLabelText('Fixed fee'), '5');
    await user.click(within(row).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mock.count('PATCH /api/v1/payment-methods/m3')).toBe(1));
    expect(bodyOf(mock, 'PATCH /api/v1/payment-methods/m3')).toMatchObject({
      fee: { fixed: 500, bps: 0 },
    });
  });

  it('saves gateway credentials together and never reveals a stored key', async () => {
    const user = userEvent.setup();
    const mock = setup(['settings.view', 'settings.payments'], {
      'PATCH /api/v1/settings': json(200, { data: SETTINGS }),
    });
    expect(await screen.findByText('Stored: sk_t…1234')).toBeInTheDocument();
    expect(screen.getByLabelText('Secret key')).toHaveValue('');
    expect(screen.getByText('Setup incomplete')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Webhook secret'), 'webhook-test');
    await user.click(screen.getByRole('button', { name: 'Save credentials' }));
    await waitFor(() => expect(mock.count('PATCH /api/v1/settings')).toBe(1));
    expect(bodyOf(mock, 'PATCH /api/v1/settings')).toEqual({
      changes: [{ key: 'payments.moyasar.webhookSecret', value: 'webhook-test' }],
    });
  });

  it('reorders inside a channel while sending the complete list', async () => {
    const user = userEvent.setup();
    const mock = setup(['settings.view', 'settings.payments'], {
      'POST /api/v1/payment-methods/reorder': json(200, { data: METHODS }),
    });
    const mada = (await screen.findByText('Mada terminal')).closest('li');
    await user.click(within(mada).getByRole('button', { name: 'Move up' }));
    await waitFor(() => expect(mock.count('POST /api/v1/payment-methods/reorder')).toBe(1));
    expect(bodyOf(mock, 'POST /api/v1/payment-methods/reorder')).toEqual({
      ids: ['m2', 'm1', 'm3', 'm4'],
    });
  });

  it('is fully read-only without settings.payments', async () => {
    setup(['settings.view']);
    expect(await screen.findByLabelText('Add a POS payment method')).toBeDisabled();
    await screen.findByText('Mada terminal');
    for (const checkbox of screen.getAllByRole('checkbox')) expect(checkbox).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add to POS' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Provider' })).toBeDisabled();
  });
});
