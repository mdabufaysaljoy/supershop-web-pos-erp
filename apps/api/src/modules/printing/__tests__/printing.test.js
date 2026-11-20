import crypto from 'node:crypto';
import { decodeZatcaQr, previewLines } from '@supershop/shared';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { useMemoryMongo } from '../../../../test/mongo.js';
import { createApp } from '../../../app.js';
import { setTranslationScheduler } from '../../i18n/localized.plugin.js';
import { seedPaymentMethods } from '../../paymentMethods/index.js';
import { seedDefaultRoles } from '../../rbac/index.js';
import { loadSettings } from '../../settings/index.js';
import { ensureSuperAdmin } from '../../staff/index.js';
import { LabelTemplate, PrinterProfile, ReceiptTemplate } from '../printer.model.js';

/** P6.3 & P6.4 — the printers a shop has, its templates, and the key that lets its tills use them. */
useMemoryMongo({ beforeAll, afterAll, afterEach });

const PW = 'staff-pass-123';
const PRINTING = '/api/v1/printing';
let app;
let rootToken;
const ids = {};

const ok = async (res, status = 200) => {
  if (res.status !== status) throw new Error(`${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data;
};
const root = {
  get: (url) => request(app).get(url).set('Authorization', `Bearer ${rootToken}`),
  post: (url, body) =>
    request(app).post(url).set('Authorization', `Bearer ${rootToken}`).send(body),
  patch: (url, body) =>
    request(app).patch(url).set('Authorization', `Bearer ${rootToken}`).send(body),
  del: (url) => request(app).delete(url).set('Authorization', `Bearer ${rootToken}`),
};

/** A throwaway key pair: the shop's own would never be in a test. */
const keys = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const setUpPrinting = () =>
  root.patch('/api/v1/settings', {
    changes: [
      { key: 'printing.enabled', value: true },
      {
        key: 'printing.qzCertificate',
        value: '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----',
      },
      { key: 'printing.qzPrivateKey', value: keys.privateKey },
    ],
  });

const makePrinter = (over = {}) =>
  root
    .post(`${PRINTING}/profiles`, { name: 'Front till', printer: 'EPSON TM-T20', ...over })
    .then((res) => ok(res, 201));

beforeEach(async () => {
  setTranslationScheduler(async () => {});
  await loadSettings();
  await Promise.all([PrinterProfile.init(), ReceiptTemplate.init(), LabelTemplate.init()]);
  app = createApp({ checks: { db: () => true, redis: async () => true } });
  await seedDefaultRoles();
  await seedPaymentMethods();
  await ensureSuperAdmin({ name: 'Root Admin', email: 'root@shop.test', password: PW });
  rootToken = (
    await request(app)
      .post('/api/v1/auth/staff/login')
      .send({ email: 'root@shop.test', password: PW })
  ).body.data.accessToken;
  ids.shop = (
    await ok(await root.post('/api/v1/branches', { code: 'SHOP', name: 'Shop' }), 201)
  ).id;
});

describe('setting printing up', () => {
  it('says it is not ready until the shop has put its keys in', async () => {
    expect(await ok(await root.get(`${PRINTING}/status`))).toEqual({
      enabled: false,
      autoPrintReceipt: true,
      engine: 'qz',
      connectorName: expect.any(String),
      configured: false,
    });
    expect((await root.get(`${PRINTING}/certificate`)).status).toBe(503);
    expect((await root.post(`${PRINTING}/sign`, { data: '{"call":"printers.find"}' })).status).toBe(
      503,
    );
  });

  it('hands out the certificate and signs a call once it is', async () => {
    await ok(await setUpPrinting());
    expect((await root.get(`${PRINTING}/certificate`)).text).toContain('BEGIN CERTIFICATE');

    const message = '{"call":"print","timestamp":1}';
    const { signature } = await ok(await root.post(`${PRINTING}/sign`, { data: message }));
    const valid = crypto
      .createVerify('RSA-SHA512')
      .update(message)
      .verify(keys.publicKey, signature, 'base64');
    expect(valid).toBe(true);
  });

  it('never gives the private key back, however it is asked for', async () => {
    await ok(await setUpPrinting());
    const settings = await ok(await root.get('/api/v1/settings?group=printing'));
    const key = settings.find((s) => s.key === 'printing.qzPrivateKey');
    expect(key.value).toEqual({ isSet: true, masked: expect.any(String) });
    expect(JSON.stringify(settings)).not.toContain('PRIVATE KEY');
  });

  it('refuses to sign for someone who is not staff', async () => {
    await ok(await setUpPrinting());
    expect(
      (
        await request(app)
          .post(`${PRINTING}/sign`)
          .send({ data: 'x'.repeat(10) })
      ).status,
    ).toBe(401);
  });

  it('refuses to sign something that is not a call', async () => {
    await ok(await setUpPrinting());
    expect((await root.post(`${PRINTING}/sign`, { data: '' })).status).toBe(400);
    expect((await root.post(`${PRINTING}/sign`, { data: 'x'.repeat(5000) })).status).toBe(400);
  });
});

describe('printing through NanoPrint instead of QZ Tray', () => {
  const pickNanoPrint = () =>
    root.patch('/api/v1/settings', {
      changes: [
        { key: 'printing.enabled', value: true },
        { key: 'printing.engine', value: 'nanoprint' },
      ],
    });

  it('is ready with no keys at all, and names the shop for the allow prompt', async () => {
    await ok(await pickNanoPrint());
    const status = await ok(await root.get(`${PRINTING}/status`));
    expect(status).toMatchObject({ engine: 'nanoprint', configured: true });

    // NanoPrint reads this call only for the name it shows the cashier — no certificate exists.
    const body = JSON.parse((await root.get(`${PRINTING}/certificate`)).text);
    expect(body.nanoprint.name).toBe(status.connectorName);
    expect(body.nanoprint.name.length).toBeLessThanOrEqual(40);
  });

  it('signs nothing: a till asking for a signature is told so rather than given one', async () => {
    await ok(await pickNanoPrint());
    expect((await root.post(`${PRINTING}/sign`, { data: '{"call":"print"}' })).status).toBe(503);
  });

  it('builds the very same receipt bytes whichever agent is chosen', async () => {
    await makePrinter({ isDefault: true });
    const shirt = await ok(
      await root.post('/api/v1/products', {
        name: 'Oxford Shirt',
        status: 'active',
        variants: [{ sku: 'OX-RED', price: 11_500 }],
      }),
      201,
    );
    await ok(
      await root.post('/api/v1/inventory/receive', {
        branchId: ids.shop,
        lines: [{ variantId: shirt.variants[0].id, qty: 5 }],
      }),
      201,
    );
    const sale = await ok(
      await root.post('/api/v1/pos/sales', {
        branchId: ids.shop,
        items: [{ variantId: shirt.variants[0].id, qty: 2 }],
        payments: [{ method: 'cash', amount: 25_000 }],
      }),
      201,
    );

    await ok(await setUpPrinting());
    const viaQz = await ok(await root.get(`${PRINTING}/receipt/${sale.id}`));
    await ok(await pickNanoPrint());
    const viaNanoPrint = await ok(await root.get(`${PRINTING}/receipt/${sale.id}`));

    expect(viaNanoPrint).toEqual(viaQz);
  });

  it('refuses an engine it does not have', async () => {
    expect(
      (
        await root.patch('/api/v1/settings', {
          changes: [{ key: 'printing.engine', value: 'printbridge' }],
        })
      ).status,
    ).toBe(400);
  });
});

describe('the printers a shop has', () => {
  it('adds one with sensible defaults and lists it', async () => {
    const printer = await makePrinter();
    expect(printer).toMatchObject({
      name: 'Front till',
      printer: 'EPSON TM-T20',
      kind: 'receipt',
      widthMm: 80,
      cut: true,
      openDrawer: false,
    });
    expect((await ok(await root.get(`${PRINTING}/profiles`))).map((p) => p.id)).toEqual([
      printer.id,
    ]);
  });

  it('keeps one default per kind and branch', async () => {
    const first = await makePrinter({ name: 'Front', isDefault: true });
    const second = await makePrinter({ name: 'Back', isDefault: true });
    const list = await ok(await root.get(`${PRINTING}/profiles`));
    expect(list.find((p) => p.id === first.id).isDefault).toBe(false);
    expect(list.find((p) => p.id === second.id).isDefault).toBe(true);
  });

  it('refuses a paper width no printer has', async () => {
    const res = await root.post(`${PRINTING}/profiles`, {
      name: 'Odd',
      printer: 'P',
      widthMm: 70,
    });
    expect(res.status).toBe(400);
  });

  it('lets a cashier see the printers but not change them', async () => {
    await makePrinter();
    const role = await ok(
      await root.post('/api/v1/roles', { name: 'Till only', permissions: ['pos.sell'] }),
      201,
    );
    await ok(
      await root.post('/api/v1/staff', {
        name: 'Cassy',
        email: 'cassy@shop.test',
        password: 'cassy-pass-123',
        roleId: role.id,
        branchIds: [ids.shop],
      }),
      201,
    );
    const token = (
      await request(app)
        .post('/api/v1/auth/staff/login')
        .send({ email: 'cassy@shop.test', password: 'cassy-pass-123' })
    ).body.data.accessToken;
    const cashier = {
      get: (url) => request(app).get(url).set('Authorization', `Bearer ${token}`),
      post: (url, body) =>
        request(app).post(url).set('Authorization', `Bearer ${token}`).send(body),
    };
    expect((await cashier.get(`${PRINTING}/profiles`)).status).toBe(200);
    expect(
      (await cashier.post(`${PRINTING}/profiles`, { name: 'Mine', printer: 'X' })).status,
    ).toBe(403);
  });
});

describe('a receipt for a sale', () => {
  /** A sale at the counter, rung up the ordinary way (P6.1). */
  const sell = async () => {
    const shirt = await ok(
      await root.post('/api/v1/products', {
        name: 'Oxford Shirt',
        status: 'active',
        variants: [{ sku: 'OX-RED', price: 11_500 }],
      }),
      201,
    );
    await ok(
      await root.post('/api/v1/inventory/receive', {
        branchId: ids.shop,
        lines: [{ variantId: shirt.variants[0].id, qty: 5 }],
      }),
      201,
    );
    return ok(
      await root.post('/api/v1/pos/sales', {
        branchId: ids.shop,
        items: [{ variantId: shirt.variants[0].id, qty: 2 }],
        payments: [{ method: 'cash', amount: 25_000 }],
      }),
      201,
    );
  };

  it('comes back as bytes for the printer it belongs on', async () => {
    const printer = await makePrinter({ isDefault: true, widthMm: 58 });
    const sale = await sell();
    const job = await ok(await root.get(`${PRINTING}/receipt/${sale.id}`));

    expect(job).toMatchObject({ printer: 'EPSON TM-T20', profileId: printer.id, widthMm: 58 });
    const lines = previewLines(Buffer.from(job.data, 'base64'));
    expect(lines).toEqual(expect.arrayContaining(['Supershop'])); // the shop's own name, from settings
    expect(lines.some((l) => l.includes(sale.orderNo))).toBe(true);
    expect(lines.some((l) => l.includes('Oxford Shirt'))).toBe(true);
    expect(lines.some((l) => l.includes('Cash'))).toBe(true);
    // Every line fits 58 mm paper (32 characters).
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(32);
  });

  it("prints a member's loyalty card as a barcode on the label printer", async () => {
    await makePrinter({ isDefault: true, kind: 'label', widthMm: 58 });
    const job = await ok(
      await root.post(`${PRINTING}/loyalty-card`, {
        cardNumber: 'LC12345678',
        name: 'Nora Said',
      }),
    );
    expect(job).toMatchObject({ cardNumber: 'LC12345678', copies: 1 });
    const bytes = [...Buffer.from(job.data, 'base64')];
    // Code 128 (GS k 73) carrying the card number — what the till scans to find the member.
    expect(bytes.some((b, i) => b === 0x1d && bytes[i + 1] === 0x6b && bytes[i + 2] === 0x49)).toBe(
      true,
    );
    expect(Buffer.from(bytes).toString('latin1')).toContain('LC12345678');
    // The member's name, and no price: a card is not a shelf label.
    expect(job.lines).toContain('Nora Said');
    expect(job.lines.join(' ')).not.toMatch(/SAR/);
  });

  it('kicks the drawer open only when that printer is asked to', async () => {
    await makePrinter({ isDefault: true, openDrawer: true });
    const sale = await sell();
    const job = await ok(await root.get(`${PRINTING}/receipt/${sale.id}`));
    expect([...Buffer.from(job.data, 'base64')].join(',')).toContain('27,112,0,25,250');
  });

  it('says so plainly when the shop has no printer set up', async () => {
    const sale = await sell();
    const res = await root.get(`${PRINTING}/receipt/${sale.id}`);
    expect(res.status).toBe(409);
  });

  it('is refused for an order from a branch the cashier does not work in', async () => {
    await makePrinter({ isDefault: true });
    const sale = await sell();
    const other = (await ok(await root.post('/api/v1/branches', { code: 'WEB', name: 'Web' }), 201))
      .id;
    const role = await ok(
      await root.post('/api/v1/roles', { name: 'Other till', permissions: ['pos.sell'] }),
      201,
    );
    await ok(
      await root.post('/api/v1/staff', {
        name: 'Omar',
        email: 'omar@shop.test',
        password: 'omar-pass-1234',
        roleId: role.id,
        branchIds: [other],
      }),
      201,
    );
    const token = (
      await request(app)
        .post('/api/v1/auth/staff/login')
        .send({ email: 'omar@shop.test', password: 'omar-pass-1234' })
    ).body.data.accessToken;
    const res = await request(app)
      .get(`${PRINTING}/receipt/${sale.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it('embeds a ZATCA TLV QR on receipts and staff invoices when tax.vatNumber is set', async () => {
    await makePrinter({ isDefault: true });
    await ok(
      await root.patch('/api/v1/settings', {
        changes: [{ key: 'tax.vatNumber', value: '300000000000003' }],
      }),
    );
    const sale = await sell();
    const job = await ok(await root.get(`${PRINTING}/receipt/${sale.id}`));
    expect(job.qr).toEqual(expect.any(String));
    const decoded = decodeZatcaQr(job.qr);
    expect(decoded).toMatchObject({
      sellerName: 'Supershop',
      vatNumber: '300000000000003',
      total: '230.00',
    });

    const staffOrder = await ok(await root.get(`/api/v1/orders/${sale.id}`));
    expect(staffOrder.shop).toMatchObject({ name: 'Supershop', vatNumber: '300000000000003' });
    expect(staffOrder.zatcaQr).toBe(job.qr);
  });

  it('uses the saved receipt identity in both preview and actual POS output', async () => {
    await makePrinter({ isDefault: true, widthMm: 80 });
    const template = await ok(
      await root.patch(`${PRINTING}/templates/receipt`, {
        identity: {
          name: 'Al Nakheel Market',
          address: 'King Fahd Road',
          phone: '+966500000001',
          email: 'hello@example.test',
          website: 'https://example.test',
        },
        fields: { showEmail: true, showWebsite: true },
      }),
    );
    expect(template.preview.shop).toMatchObject({
      name: 'Al Nakheel Market',
      email: 'hello@example.test',
    });
    expect(template.preview.lines).toEqual(expect.arrayContaining(['Al Nakheel Market']));

    const sale = await sell();
    const job = await ok(await root.get(`${PRINTING}/receipt/${sale.id}`));
    const lines = previewLines(Buffer.from(job.data, 'base64'));
    expect(lines).toEqual(
      expect.arrayContaining([
        'Al Nakheel Market',
        'King Fahd Road',
        '+966500000001',
        'hello@example.test',
        'https://example.test',
      ]),
    );
  });
});

describe('receipt & label templates (P6.4)', () => {
  it('returns default templates with live preview and saves receipt customizations', async () => {
    const initial = await ok(await root.get(`${PRINTING}/templates`));
    expect(initial.receipt).toMatchObject({
      lang: 'en',
      widthMm: 80,
      fields: expect.objectContaining({ showQr: true, showVatBreakdown: true }),
      preview: expect.objectContaining({ widthMm: 80, charsPerLine: 48 }),
    });
    expect(initial.label).toMatchObject({
      widthMm: 58,
      heightMm: 30,
      barcodeHeight: 64,
    });

    const updated = await ok(
      await root.patch(`${PRINTING}/templates/receipt`, {
        lang: 'bilingual',
        widthMm: 58,
        headerText: 'Welcome to Supershop',
        footerText: 'No refunds without receipt',
        fields: { showSku: true, showCustomer: false },
      }),
    );
    expect(updated).toMatchObject({
      lang: 'bilingual',
      widthMm: 58,
      fields: expect.objectContaining({ showSku: true, showCustomer: false }),
    });
    expect(updated.preview.lines.some((l) => l.includes('Welcome to Supershop'))).toBe(true);
    expect(updated.preview.lines.some((l) => l.includes('No refunds without receipt'))).toBe(true);
    expect(updated.preview.lines.some((l) => l.includes('OX-RED-L'))).toBe(true);
  });

  it('saves label template dimensions and renders a barcode label print job', async () => {
    const labelPrinter = await makePrinter({
      name: 'Label printer',
      printer: 'Zebra ZD220',
      kind: 'label',
      widthMm: 58,
      isDefault: true,
    });
    const tpl = await ok(
      await root.patch(`${PRINTING}/templates/label`, {
        widthMm: 40,
        heightMm: 25,
        barcodeHeight: 50,
        fields: { showShopName: true, showSku: true },
      }),
    );
    expect(tpl).toMatchObject({
      widthMm: 40,
      heightMm: 25,
      barcodeHeight: 50,
      fields: expect.objectContaining({ showShopName: true, showSku: true }),
    });

    const job = await ok(
      await root.post(`${PRINTING}/label`, {
        name: 'Oxford Shirt',
        variant: 'Red / L',
        sku: 'OX-RED-L',
        barcode: '6281000000014',
        price: 11_500,
        copies: 2,
      }),
    );
    expect(job).toMatchObject({
      printer: 'Zebra ZD220',
      profileId: labelPrinter.id,
      widthMm: 40,
      heightMm: 25,
      copies: 2,
    });
    expect(job.lines.some((l) => l.includes('Supershop'))).toBe(true);
    expect(job.lines.some((l) => l.includes('Oxford Shirt'))).toBe(true);
  });
});
