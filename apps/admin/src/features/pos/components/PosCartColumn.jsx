import { PERMISSIONS as P } from '@supershop/shared';
import { FormField, MoneyInput, PlainTextInput } from '@supershop/ui';
import { ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fmt } from '@/lib/format';
import { usePublicSettings } from '@/features/settings/hooks';
import { useCan } from '@/lib/permissions';

const halalas = (value) => {
  const n = Number(value);
  return value !== '' && Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};

/**
 * A discount is money off or a PERCENTAGE off, and the two are not the same number: money is in
 * halalas, a percentage is in basis points (7.5% = 750). Sending a percentage as money is how
 * "10% off" became "10 halalas off".
 */
const toDiscount = (type, typed, maxBps) => {
  const value = halalas(typed); // both scale by 100: 25.00 → 2500 halalas, 7.5% → 750 bps
  if (!value) return null;
  // A percentage beyond what the shop allows is REFUSED by the API, which would leave the till
  // showing stale totals and a "prices could not be checked" banner. Hold it at the limit instead.
  return { type, value: type === 'percent' ? Math.min(value, maxBps) : value };
};

/** What the box shows for the discount already on the basket, in the unit it is typed in. */
const typedValue = (orderDiscount, type) =>
  orderDiscount?.type === type ? String(orderDiscount.value / 100) : '';

/**
 * POS Column 3: Dedicated Product Cart Column
 * Displays basket lines with stepper quantities, line discounts, subtotal, and cart discounts.
 */
export function PosCartColumn({
  sale,
  subtotal,
  onOrderDiscount,
  onNote,
  needsStockReason,
  children,
}) {
  const { t } = useTranslation();
  const can = useCan();
  const mayDiscount = can(P.POS_DISCOUNT);
  const [discountType, setDiscountType] = useState('amount');
  /** The most this shop lets a cashier take off, as a percentage (`pos.maxDiscountBps`). */
  const maxBps = usePublicSettings().data?.['pos.maxDiscountBps'] ?? 10_000;
  const atLimit =
    discountType === 'percent' && sale?.orderDiscount?.type === 'percent'
      ? sale.orderDiscount.value >= maxBps
      : false;

  const lineCount = sale?.lines?.length ?? 0;
  const noteLength = sale?.note?.trim().length ?? 0;
  const noteInvalid = (needsStockReason || noteLength > 0) && noteLength < 3;

  return (
    <div className="flex flex-col h-full overflow-hidden rounded border border-border bg-card p-4 text-card-foreground shadow-2xs">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-border pb-3 mb-2">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded bg-primary/10 text-primary">
            <ShoppingCart className="size-3.5" />
          </div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
            {t('pos.cart.title', 'Cart')}
          </h2>
        </div>
        <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
          {lineCount} line{lineCount !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Cart Lines Scrollable Area */}
      <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>

      {/* Cart Financial Breakdown (Subtotal & Whole Basket Discount) */}
      <div className="shrink-0 border-t border-border pt-3 mt-2 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{t('pos.cart.subtotal', 'Subtotal (incl. VAT)')}</span>
          <span className="font-bold text-foreground tabular-nums">{fmt.money(subtotal)}</span>
        </div>

        {mayDiscount && (
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{t('pos.lines.discount', 'Discount')}</span>
            <div className="flex items-center gap-1.5">
              <select
                value={discountType}
                aria-label={t('pos.lines.discountType', 'Discount type')}
                onChange={(e) => {
                  const next = e.target.value;
                  setDiscountType(next);
                  // The figure on screen means something different now, so it does not carry over.
                  if (sale?.orderDiscount) onOrderDiscount(null);
                }}
                className="h-7 rounded border border-border bg-background px-1.5 text-[11px] font-medium text-foreground outline-none"
              >
                <option value="amount">{t('pos.lines.discountAmount', 'Amount')}</option>
                <option value="percent">{t('pos.lines.discountPercent', 'Percent')}</option>
              </select>
              <MoneyInput
                value={typedValue(sale?.orderDiscount, discountType)}
                aria-label={t('pos.lines.orderDiscount', 'Off the whole basket')}
                placeholder={discountType === 'percent' ? '0.0' : '0.00'}
                currency={discountType === 'percent' ? '%' : undefined}
                className="h-7 w-20 rounded border border-rose-300 focus:border-rose-500 text-rose-600 text-end text-xs font-semibold px-2 outline-none"
                onChange={(e) => onOrderDiscount(toDiscount(discountType, e.target.value, maxBps))}
              />
            </div>
          </div>
        )}

        {mayDiscount && atLimit && maxBps < 10_000 && (
          <p className="text-[10px] text-amber-700 dark:text-amber-400">
            {t('pos.lines.discountCapped', { percent: maxBps / 100 })}
          </p>
        )}

        <FormField
          label={t('pos.cart.saleReason')}
          description={t('pos.cart.saleReasonHelp')}
          error={noteInvalid ? t('pos.cart.saleReasonMinimum') : undefined}
          required={needsStockReason}
        >
          <PlainTextInput
            value={sale?.note ?? ''}
            minLength={3}
            maxLength={300}
            required={needsStockReason}
            aria-invalid={noteInvalid || undefined}
            placeholder={t('pos.cart.saleReasonPlaceholder')}
            className="h-8 w-full rounded border border-border bg-background px-2 text-xs text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
            onChange={(event) => onNote(event.target.value)}
          />
        </FormField>
      </div>
    </div>
  );
}
