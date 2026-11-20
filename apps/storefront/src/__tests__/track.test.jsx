// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '@/i18n/dictionaries/en.json';
import { I18nProvider } from '@/i18n/I18nProvider';
import { pickNamespaces } from '@/i18n/translate';

/** P3.6 — order progress by either order number or the phone used at checkout. */
let search = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => search,
  usePathname: () => '/track',
}));

const { CartProvider } = await import('@/components/cart/CartProvider');
const { TrackOrderView } = await import('@/components/track/TrackOrderView');

const FMT = {
  lang: 'en',
  digits: 'latn',
  timeZone: 'Asia/Riyadh',
  calendar: 'gregorian',
  currency: 'SAR',
};
const ORDER = {
  orderNo: 'ORD-000007',
  status: 'shipped',
  placedAt: '2026-10-13T09:00:00.000Z',
  updatedAt: '2026-10-14T06:00:00.000Z',
};
const result = (orders = [ORDER], lookup = 'number', hasMore = false) => ({
  lookup,
  orders,
  hasMore,
});
const json = (status, body) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );

function setup(track) {
  const fetchMock = vi.fn((url) => {
    const u = String(url);
    if (u.startsWith('/api/v1/cart')) return json(200, { data: { items: [], totals: {} } });
    if (u.startsWith('/api/v1/checkout/track')) return track(u);
    return json(404, { error: { code: 'NOT_FOUND' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(
    <I18nProvider lang="en" dict={pickNamespaces(en)}>
      <CartProvider fmtOptions={FMT}>
        <TrackOrderView />
      </CartProvider>
    </I18nProvider>,
  );
  return fetchMock;
}
const submitNumber = async (number) => {
  await userEvent.type(screen.getByLabelText(/^Order number/), number);
  await userEvent.click(screen.getByRole('button', { name: 'Find orders' }));
};
const submitPhone = async (phone) => {
  await userEvent.type(screen.getByLabelText(/^Mobile number/), phone);
  await userEvent.click(screen.getByRole('button', { name: 'Find orders' }));
};

afterEach(() => {
  vi.unstubAllGlobals();
  search = new URLSearchParams();
});

describe('tracking an order', () => {
  it('looks up one normalized order number and draws its progress', async () => {
    const m = setup(() => json(200, { data: result() }));
    await submitNumber('ord-000007');

    await screen.findByText('ORD-000007');
    const asked = m.mock.calls.map(([u]) => String(u)).find((u) => u.includes('/track'));
    expect(asked).toContain('number=ORD-000007');
    expect(asked).not.toContain('phone=');

    const steps = within(screen.getByRole('list', { name: 'Order progress' }));
    expect(steps.getByText('Order placed')).toBeInTheDocument();
    expect(steps.getByText('On its way')).toBeInTheDocument();
    expect(screen.getByText('Where your order is now')).toBeInTheDocument();
  });

  it('lists the orders for a normalized phone and opens one progress view', async () => {
    const older = {
      ...ORDER,
      orderNo: 'ORD-000006',
      status: 'processing',
      placedAt: '2026-10-12T09:00:00.000Z',
    };
    const m = setup(() => json(200, { data: result([ORDER, older], 'phone') }));
    await submitPhone('٠٥١٢٣٤٥٦٧٨');

    expect(await screen.findByRole('heading', { name: 'Your orders' })).toBeInTheDocument();
    expect(screen.getByText('ORD-000007')).toBeInTheDocument();
    expect(screen.getByText('ORD-000006')).toBeInTheDocument();
    const asked = m.mock.calls.map(([u]) => String(u)).find((u) => u.includes('/track'));
    expect(asked).toContain(`phone=${encodeURIComponent('+966512345678')}`);
    expect(asked).not.toContain('number=');

    await userEvent.click(screen.getAllByRole('button', { name: 'View progress' })[0]);
    expect(screen.getByRole('list', { name: 'Order progress' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back to your orders' }));
    expect(screen.getByRole('heading', { name: 'Your orders' })).toBeInTheDocument();
  });

  it('keeps only the identifier the customer is currently entering', async () => {
    setup(() => json(200, { data: result() }));
    const number = screen.getByLabelText(/^Order number/);
    const phone = screen.getByLabelText(/^Mobile number/);
    await userEvent.type(number, 'ORD-000007');
    await userEvent.type(phone, '0512345678');
    expect(number).toHaveValue('');
    expect(phone).toHaveValue('0512345678');
  });

  it('explains an unknown identifier without exposing anything else', async () => {
    setup(() => json(404, { error: { code: 'NOT_FOUND' } }));
    await submitNumber('ORD-000009');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We cannot find orders with that order number or mobile number.',
    );
  });

  it('validates before asking the API', async () => {
    const m = setup(() => json(200, { data: result() }));
    await submitNumber('nonsense');
    expect(m.mock.calls.some(([u]) => String(u).includes('/track'))).toBe(false);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('looks the order up straight away when a link carries its number', async () => {
    search = new URLSearchParams('order=ORD-000007&phone=0512345678');
    const m = setup(() => json(200, { data: result() }));
    expect(await screen.findByText('ORD-000007')).toBeInTheDocument();
    const asked = m.mock.calls.map(([u]) => String(u)).find((u) => u.includes('/track'));
    expect(asked).not.toContain('phone=');
  });

  it('shows the parcel once it is on its way', async () => {
    setup(() =>
      json(200, {
        data: result([
          {
            ...ORDER,
            shipment: {
              carrier: 'Aramex',
              trackingNumber: 'ARX-123456',
              trackingUrl: 'https://carrier.test/ARX-123456',
              shippedAt: '2026-10-14T06:00:00.000Z',
            },
          },
        ]),
      }),
    );
    await submitNumber('ORD-000007');
    expect(await screen.findByText('On its way', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('Carrier: Aramex', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('ARX-123456')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Follow it with the carrier' })).toHaveAttribute(
      'href',
      'https://carrier.test/ARX-123456',
    );
  });

  it('replaces the steps with one clear line for an order that stopped', async () => {
    setup(() => json(200, { data: result([{ ...ORDER, status: 'cancelled' }]) }));
    await submitNumber('ORD-000007');
    expect(await screen.findByText('Cancelled')).toBeInTheDocument();
    expect(screen.getByText(/This order was cancelled/)).toBeInTheDocument();
    expect(screen.queryByText('Where your order is now')).not.toBeInTheDocument();
  });
});
