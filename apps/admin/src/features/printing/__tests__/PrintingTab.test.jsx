import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/features/auth/store';
import { SettingsPage } from '@/features/settings/pages/SettingsPage';
import { json, mockFetch } from '@/test/fetchMock';

const mockListPrinters = vi.hoisted(() => vi.fn());
vi.mock('@/lib/printConnector', () => ({
  listPrinters: mockListPrinters,
  PRINT_CONNECTOR_ERROR: { CLIENT_BLOCKED: 'CLIENT_BLOCKED' },
}));

/**
 * P6.4 — Settings → Printing: the print agent (QZ Tray or NanoPrint), printer profiles, and the
 * receipt & label template editors.
 */
const bodyOf = (m, key) => JSON.parse(m.calls.filter((c) => c.key === key).at(-1).init.body);

const SETTINGS = [
  { key: 'store.name', group: 'general', value: 'Supershop', editable: true },
  { key: 'tax.vatNumber', group: 'tax', value: '300000000000003', editable: true },
  { key: 'printing.enabled', group: 'printing', value: true, editable: true },
  { key: 'printing.engine', group: 'printing', value: 'qz', editable: true },
  { key: 'printing.autoPrintReceipt', group: 'printing', value: true, editable: true },
  {
    key: 'printing.qzCertificate',
    group: 'printing',
    value: '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----',
    editable: true,
  },
  {
    key: 'printing.qzPrivateKey',
    group: 'printing',
    value: { isSet: true, masked: '----…KEY-' },
    secret: true,
  },
];

const PROFILES = [
  {
    id: 'p1',
    name: 'Front till',
    printer: 'EPSON TM-T20',
    kind: 'receipt',
    widthMm: 80,
    cut: true,
    openDrawer: false,
    isDefault: true,
  },
];

const TEMPLATES = {
  receipt: {
    lang: 'en',
    widthMm: 80,
    logoMediaId: null,
    logo: null,
    headerText: { en: '' },
    footerText: { en: 'Thank you' },
    fields: {
      showAddress: true,
      showPhone: true,
      showVatNumber: true,
      showBranch: false,
      showCashier: true,
      showCustomer: true,
      showSku: true,
      showVatBreakdown: true,
      showQr: true,
    },
    labels: {
      receipt: { en: 'Receipt' },
      date: { en: 'Date' },
      branch: { en: 'Branch' },
      cashier: { en: 'Served by' },
      subtotal: { en: 'Subtotal' },
      discount: { en: 'Discount' },
      vat: { en: 'VAT' },
      total: { en: 'Total' },
      change: { en: 'Change' },
      customer: { en: 'Customer' },
    },
    preview: {
      widthMm: 80,
      charsPerLine: 48,
      lines: ['Supershop'],
      qr: 'AQlTdXBlcnNob3ACDzMwMDAwMDAwMDAwMDAwMwMUMjAyNi0xMC0xNFQxNDozMDowMFoEBjIxNS4wMAUFNDI4LjA0',
    },
  },
  label: {
    widthMm: 58,
    heightMm: 30,
    barcodeHeight: 64,
    fields: {
      showShopName: false,
      showName: true,
      showVariant: true,
      showPrice: true,
      showSku: false,
      showBarcodeText: true,
    },
  },
};

function setup(permissions = ['settings.view', 'settings.printing'], extraRoutes = {}, over = {}) {
  useAuthStore.setState({
    status: 'authenticated',
    accessToken: 't',
    profile: { name: 'A' },
    access: { permissions },
  });
  const m = mockFetch({
    'GET /api/v1/printing/status': json(200, {
      data: {
        enabled: true,
        autoPrintReceipt: true,
        engine: 'qz',
        connectorName: 'Supershop',
        configured: true,
        ...(over.status ?? {}),
      },
    }),
    'GET /api/v1/printing/profiles': json(200, { data: PROFILES }),
    'GET /api/v1/printing/templates': json(200, { data: TEMPLATES }),
    'GET /api/v1/settings': json(200, { data: over.settings ?? SETTINGS }),
    ...extraRoutes,
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={['/settings?tab=printing']}>
        <SettingsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return m;
}

beforeEach(() => {
  vi.useRealTimers();
  mockListPrinters.mockReset().mockResolvedValue(['EPSON TM-T20']);
});
afterEach(() => vi.unstubAllGlobals());

describe('Settings → Printing (P6.4)', () => {
  it('shows QZ Tray status, printer profiles, live thermal receipt preview with ZATCA QR, and label preview', async () => {
    setup();
    expect(await screen.findByText('Ready')).toBeInTheDocument();
    expect(screen.getByText('Front till')).toBeInTheDocument();
    expect(screen.getByText('EPSON TM-T20')).toBeInTheDocument();

    const receiptPreview = screen.getByTestId('receipt-preview');
    expect(within(receiptPreview).getByText(/Supershop/)).toBeInTheDocument();
    expect(
      within(receiptPreview).getByTestId('receipt-preview-qr').querySelector('svg'),
    ).not.toBeNull();

    const labelPreview = screen.getByTestId('label-preview');
    expect(within(labelPreview).getByText('Oxford Shirt')).toBeInTheDocument();
    expect(within(labelPreview).getByText('58 × 30 mm')).toBeInTheDocument();
  });

  it('switches the shop to NanoPrint, and then asks for no keys at all', async () => {
    const user = userEvent.setup();
    const m = setup(['settings.view', 'settings.printing'], {
      'PATCH /api/v1/settings': json(200, { data: SETTINGS }),
    });
    await screen.findByText('Front till');

    // QZ Tray is the default, so its keys are on the page.
    expect(screen.getByLabelText('QZ Tray private key (PEM)')).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText('Print agent on the counter machine'),
      'nanoprint',
    );
    await waitFor(() => expect(m.count('PATCH /api/v1/settings')).toBe(1));
    expect(bodyOf(m, 'PATCH /api/v1/settings')).toEqual({
      changes: [{ key: 'printing.engine', value: 'nanoprint' }],
    });
  });

  it('shows NanoPrint as ready with nothing to set up, and hides the QZ keys', async () => {
    setup(
      ['settings.view', 'settings.printing'],
      {},
      {
        status: { engine: 'nanoprint', configured: true },
        settings: SETTINGS.map((s) =>
          s.key === 'printing.engine' ? { ...s, value: 'nanoprint' } : s,
        ),
      },
    );
    expect(await screen.findByText('Ready')).toBeInTheDocument();
    expect(screen.getByText(/Nothing to configure/)).toBeInTheDocument();
    expect(screen.queryByLabelText('QZ Tray private key (PEM)')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('QZ Tray public certificate (PEM)')).not.toBeInTheDocument();
    // The receipt and label editors are untouched by the choice of agent.
    expect(screen.getByText('Receipt template')).toBeInTheDocument();
    expect(screen.getByText('Barcode label template')).toBeInTheDocument();
  });

  it('replaces a remembered local denial with exact recovery steps and a retry', async () => {
    const user = userEvent.setup();
    const blocked = new Error('The local print connection was blocked.');
    blocked.code = 'CLIENT_BLOCKED';
    mockListPrinters.mockRejectedValueOnce(blocked).mockResolvedValueOnce(['EPSON TM-T20']);
    setup();
    await screen.findByText('Front till');

    await user.click(screen.getByRole('button', { name: 'Find printers on this machine' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This site was blocked from the local print agent',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Advanced → Site Manager');
    expect(screen.queryByText('Connection blocked by client')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry connection' }));
    await waitFor(() => expect(mockListPrinters).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/1 printer found/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('adds a printer profile', async () => {
    const user = userEvent.setup();
    const m = setup(['settings.view', 'settings.printing'], {
      'POST /api/v1/printing/profiles': ({ init }) =>
        json(201, { data: { id: 'p2', ...JSON.parse(init.body) } }),
    });
    await screen.findByText('Front till');
    await user.type(screen.getByLabelText('Label in admin'), 'Shelf labeler');
    await user.type(screen.getByLabelText('Printer name on the machine'), 'Zebra ZD220');
    await user.selectOptions(screen.getByLabelText('Printer type'), 'label');
    await user.click(screen.getByRole('button', { name: 'Add printer' }));

    await waitFor(() => expect(m.count('POST /api/v1/printing/profiles')).toBe(1));
    expect(bodyOf(m, 'POST /api/v1/printing/profiles')).toMatchObject({
      name: 'Shelf labeler',
      printer: 'Zebra ZD220',
      kind: 'label',
    });
  });

  it('updates receipt identity, language, paper width, footer and fields from one editor', async () => {
    const user = userEvent.setup();
    const m = setup(['settings.view', 'settings.printing'], {
      'PATCH /api/v1/printing/templates/receipt': ({ init }) =>
        json(200, { data: { ...TEMPLATES.receipt, ...JSON.parse(init.body) } }),
    });
    await screen.findByText('Receipt template');

    await user.selectOptions(screen.getByLabelText('Receipt language'), 'bilingual');
    const footerInput = screen.getByLabelText('Footer line');
    await user.clear(footerInput);
    await user.type(footerInput, 'Visit us again');

    const nameInput = screen
      .getAllByLabelText('Shop name')
      .find((element) => element.type === 'text');
    await user.clear(nameInput);
    await user.type(nameInput, 'Al Nakheel Market');
    expect(screen.getByText('Save to update the printer and preview.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save receipt template' }));
    await waitFor(() => expect(m.count('PATCH /api/v1/printing/templates/receipt')).toBe(1));
    expect(bodyOf(m, 'PATCH /api/v1/printing/templates/receipt')).toMatchObject({
      lang: 'bilingual',
      footerText: 'Visit us again',
      identity: expect.objectContaining({ name: 'Al Nakheel Market' }),
    });
  });

  it('updates the barcode label template dimensions and fields', async () => {
    const user = userEvent.setup();
    const m = setup(['settings.view', 'settings.printing'], {
      'PATCH /api/v1/printing/templates/label': ({ init }) =>
        json(200, { data: { ...TEMPLATES.label, ...JSON.parse(init.body) } }),
    });
    await screen.findByText('Barcode label template');

    await user.click(screen.getByLabelText('SKU line'));
    expect(
      within(screen.getByTestId('label-preview')).getByText('SKU: OX-RED-L'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save label template' }));
    await waitFor(() => expect(m.count('PATCH /api/v1/printing/templates/label')).toBe(1));
    expect(bodyOf(m, 'PATCH /api/v1/printing/templates/label')).toMatchObject({
      widthMm: 58,
      heightMm: 30,
      fields: expect.objectContaining({ showSku: true }),
    });
  });

  it('reads as three steps, and says which of them are still to do', async () => {
    setup(['settings.view', 'settings.printing'], {
      // Keys in, but no printer added yet: step 1 done, step 2 waiting.
      'GET /api/v1/printing/profiles': json(200, { data: [] }),
    });
    expect(await screen.findByText('Connect this computer to the printers')).toBeInTheDocument();
    expect(screen.getByText('The printers at this shop')).toBeInTheDocument();
    expect(screen.getByText('What a receipt and a label say')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('Not set up yet').length).toBeGreaterThan(0));
  });
});
