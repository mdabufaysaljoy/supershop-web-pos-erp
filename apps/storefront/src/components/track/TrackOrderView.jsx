'use client';

import { createCheckoutSchemas, ORDER, trackingTimeline } from '@supershop/shared';
import { FormField, PhoneInput, PlainTextInput } from '@supershop/ui';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { useLang, useT } from '@/i18n/I18nProvider';
import { checkoutRequest, detailsToErrors } from '@/lib/checkout';
import { fieldError } from '@/lib/fieldError';
import { OrderTimeline } from './OrderTimeline';

/** Public order progress by either order number or the phone used at checkout. */
const schemas = createCheckoutSchemas();

export function TrackOrderView() {
  const t = useT();
  const lang = useLang();
  const { fmt } = useCart();
  const params = useSearchParams();
  const orderParam = params.get('order') ?? '';
  const [form, setForm] = useState({
    number: orderParam,
    phone: orderParam ? '' : (params.get('phone') ?? ''),
  });
  const [errors, setErrors] = useState({});
  const [state, setState] = useState({ result: null, error: null, busy: false });
  const [selected, setSelected] = useState(null);
  const autoRan = useRef(false);

  const lookup = useCallback(
    async (values) => {
      const parsed = schemas.trackQuery.safeParse({ ...values, lang });
      if (!parsed.success) {
        setErrors(
          detailsToErrors(
            parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
          ),
        );
        return;
      }
      setErrors({});
      setSelected(null);
      setState({ result: null, error: null, busy: true });
      try {
        const query = new URLSearchParams();
        if (parsed.data.number) query.set('number', parsed.data.number);
        if (parsed.data.phone) query.set('phone', parsed.data.phone);
        const result = await checkoutRequest('GET', `/track?${query}`, { lang });
        setState({ result, error: null, busy: false });
      } catch (err) {
        setState({
          result: null,
          busy: false,
          error:
            err.status === 404
              ? 'track.notFound'
              : err.code === 'RATE_LIMITED'
                ? 'track.tooMany'
                : err.code === 'NETWORK_ERROR'
                  ? 'cart.errors.NETWORK_ERROR'
                  : 'track.failed',
        });
      }
    },
    [lang],
  );

  // A confirmation or account link can carry either value and show the answer straight away.
  useEffect(() => {
    if (autoRan.current || (!form.number && !form.phone)) return;
    autoRan.current = true;
    void lookup(form);
  }, [form, lookup]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  return (
    <div className="grid gap-8">
      <form
        className="grid gap-4 rounded-xl border p-5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-start"
        onSubmit={(e) => {
          e.preventDefault();
          if (!state.busy) void lookup(form);
        }}
        noValidate
      >
        <FormField
          label={t('track.orderNumber')}
          description={t('track.orderNumberHint', { prefix: ORDER.NUMBER_PREFIX })}
          error={fieldError(t, errors.number)}
        >
          <PlainTextInput
            dir="ltr"
            autoComplete="off"
            maxLength={20}
            placeholder={`${ORDER.NUMBER_PREFIX}000123`}
            value={form.number}
            onChange={(e) => set({ number: e.target.value, ...(e.target.value && { phone: '' }) })}
          />
        </FormField>
        <span className="self-center text-center text-sm font-medium text-muted-foreground">
          {t('track.or')}
        </span>
        <FormField
          label={t('track.phone')}
          description={t('checkout.phoneHint')}
          error={fieldError(t, errors.phone)}
        >
          <PhoneInput
            autoComplete="tel"
            value={form.phone}
            onChange={(e) => set({ phone: e.target.value, ...(e.target.value && { number: '' }) })}
          />
        </FormField>
        <button
          type="submit"
          disabled={state.busy}
          className="h-11 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground disabled:opacity-60 sm:col-span-3 sm:justify-self-start"
        >
          {state.busy ? t('track.searching') : t('track.submit')}
        </button>
      </form>

      {state.error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive"
        >
          {t(state.error)}
        </p>
      )}

      {state.result?.lookup === 'phone' && !selected && (
        <TrackedOrderList
          result={state.result}
          fmt={fmt}
          onSelect={(order) => setSelected(order)}
        />
      )}
      {state.result?.lookup === 'number' && (
        <TrackedOrder order={state.result.orders[0]} fmt={fmt} />
      )}
      {selected && (
        <div className="grid gap-4">
          <button
            type="button"
            className="justify-self-start text-sm font-medium text-primary underline underline-offset-4"
            onClick={() => setSelected(null)}
          >
            {t('track.backToOrders')}
          </button>
          <TrackedOrder order={selected} fmt={fmt} />
        </div>
      )}
    </div>
  );
}

function TrackedOrderList({ result, fmt, onSelect }) {
  const t = useT();
  return (
    <section className="grid gap-4" aria-live="polite">
      <h2 className="text-xl font-semibold">{t('track.ordersTitle')}</h2>
      <ul className="grid gap-3">
        {result.orders.map((order) => (
          <li
            key={order.orderNo}
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4"
          >
            <div className="grid gap-1">
              <p className="font-mono font-semibold">{order.orderNo}</p>
              <p className="text-sm text-muted-foreground">
                {t('track.placedOn', { date: fmt.date(order.placedAt) })}
              </p>
              <p className="text-sm font-medium">{t(`account.orders.status.${order.status}`)}</p>
            </div>
            <button
              type="button"
              className="h-9 rounded-md border px-4 text-sm font-medium hover:bg-muted"
              onClick={() => onSelect(order)}
            >
              {t('track.viewProgress')}
            </button>
          </li>
        ))}
      </ul>
      {result.hasMore && <p className="text-sm text-muted-foreground">{t('track.moreOrders')}</p>}
    </section>
  );
}

function TrackedOrder({ order, fmt }) {
  const t = useT();
  const timeline = trackingTimeline(order.status);
  return (
    <section className="grid gap-6" aria-live="polite">
      <div className="grid gap-1">
        <h2 className="text-xl font-semibold">{order.orderNo}</h2>
        <p className="text-sm text-muted-foreground">
          {t('track.placedOn', { date: fmt.date(order.placedAt) })}
        </p>
      </div>

      <OrderTimeline timeline={timeline} updatedAt={order.updatedAt} fmt={fmt} />

      {order.shipment && <ShipmentCard shipment={order.shipment} fmt={fmt} />}
    </section>
  );
}

/** Where the parcel is, in the courier's own words. */
function ShipmentCard({ shipment, fmt }) {
  const t = useT();
  return (
    <div className="grid gap-1 rounded-xl border p-5 text-sm">
      <p className="font-medium">{t('track.shipment.title')}</p>
      <p className="text-muted-foreground">
        {t('track.shipment.carrier', { carrier: shipment.carrier })}
        {shipment.shippedAt ? ` · ${fmt.date(shipment.shippedAt)}` : ''}
      </p>
      {shipment.trackingNumber && (
        <p className="text-muted-foreground">
          {t('track.shipment.number')}: <span dir="ltr">{shipment.trackingNumber}</span>
        </p>
      )}
      {shipment.trackingUrl && (
        <a
          href={shipment.trackingUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="justify-self-start underline underline-offset-4"
        >
          {t('track.shipment.follow')}
        </a>
      )}
    </div>
  );
}
