import { BarcodeInput, IntegerInput, MoneyInput } from '@supershop/ui';
import { Images, ScanBarcode, WandSparkles } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { fieldMessage } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { comboLabel } from '../form';
import { BarcodePreviewDialog } from './BarcodePreviewDialog';

/**
 * One row per sellable variant. Turning a combination off (Active) hides it from the storefront
 * without deleting its history. Money in major units ("49.00").
 */
export function VariantTable({
  variants,
  options,
  gallery,
  onChange,
  errors,
  canViewCost,
  disabled,
  currency,
  sharedPrice = '',
  productName = '',
  onGenerateBarcodes,
}) {
  const { t } = useTranslation();
  const [imagesFor, setImagesFor] = useState(null); // row index
  const [previewFor, setPreviewFor] = useState(null); // row index
  const [generating, setGenerating] = useState(false);
  /** Scanner workflow: after a scan (Enter) jump to the same field in the next row. */
  const focusNext = (field, i) =>
    document.querySelector(`[data-variant-field="${field}"][data-row="${i + 1}"]`)?.focus();
  /** Fills empty barcodes (all rows, or one) with newly generated in-store EAN-13 codes. */
  const generate = async (rows) => {
    setGenerating(true);
    try {
      const codes = await onGenerateBarcodes(rows.length);
      const byRow = new Map(rows.map((r, k) => [r, codes[k]]));
      onChange(variants.map((v, j) => (byRow.get(j) ? { ...v, barcode: byRow.get(j) } : v)));
    } finally {
      setGenerating(false);
    }
  };
  const emptyBarcodeRows = variants.flatMap((v, i) => (v.barcode ? [] : [i]));
  const set = (i, patch) => onChange(variants.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const err = (i, field) => errors[`variants.${i}.${field}`];

  const cell = (i, field, Input, props = {}) => {
    const message = fieldMessage(t, err(i, field));
    return (
      <div className="grid min-w-28 gap-1">
        <Input
          value={variants[i][field]}
          data-variant-field={field}
          data-row={i}
          aria-label={t(`products.variants.${field}For`, { variant: rowLabel(i) })}
          aria-invalid={message ? true : undefined}
          disabled={disabled}
          onChange={(e) => set(i, { [field]: e.target.value })}
          {...props}
        />
        {message && <span className="text-xs whitespace-normal text-destructive">{message}</span>}
      </div>
    );
  };
  const codeCell = (i, field) =>
    cell(i, field, BarcodeInput, { onScan: () => focusNext(field, i), className: 'min-w-36' });
  const rowLabel = (i) =>
    comboLabel(variants[i].optionValues, options) || t('products.variants.default');
  const hasSharedPrice = sharedPrice !== '' && Number.isFinite(Number(sharedPrice));
  const usesSharedPrice = (price) => hasSharedPrice && Number(price) === Number(sharedPrice);

  return (
    <div className="grid gap-3">
      {!disabled && onGenerateBarcodes && emptyBarcodeRows.length > 0 && (
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={generating}
            onClick={() => generate(emptyBarcodeRows)}
          >
            <WandSparkles className="size-4" aria-hidden />
            {t('products.barcodes.generateMissing', { count: emptyBarcodeRows.length })}
          </Button>
        </div>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('products.variants.variant')}</TableHead>
            <TableHead>{t('products.variants.sku')}</TableHead>
            <TableHead>{t('products.variants.barcode')}</TableHead>
            <TableHead>{t('products.variants.price')}</TableHead>
            <TableHead>{t('products.variants.compareAtPrice')}</TableHead>
            {canViewCost && <TableHead>{t('products.variants.cost')}</TableHead>}
            <TableHead>{t('products.variants.weightGrams')}</TableHead>
            <TableHead>{t('products.variants.images')}</TableHead>
            <TableHead>{t('products.variants.active')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {variants.map((v, i) => (
            <TableRow
              key={v.id ?? `new:${JSON.stringify(v.optionValues)}`}
              className={cn(!v.isActive && 'opacity-60')}
            >
              <TableCell className="font-medium">
                {rowLabel(i)}
                {fieldMessage(t, err(i, 'optionValues')) && (
                  <span className="block text-xs text-destructive">
                    {fieldMessage(t, err(i, 'optionValues'))}
                  </span>
                )}
              </TableCell>
              <TableCell>{codeCell(i, 'sku')}</TableCell>
              <TableCell>
                <div className="flex items-start gap-1">
                  {codeCell(i, 'barcode')}
                  {v.barcode ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('products.barcodes.showFor', { variant: rowLabel(i) })}
                      onClick={() => setPreviewFor(i)}
                    >
                      <ScanBarcode className="size-4" aria-hidden />
                    </Button>
                  ) : (
                    !disabled &&
                    onGenerateBarcodes && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={generating}
                        aria-label={t('products.barcodes.generateFor', { variant: rowLabel(i) })}
                        onClick={() => generate([i])}
                      >
                        <WandSparkles className="size-4" aria-hidden />
                      </Button>
                    )
                  )}
                </div>
              </TableCell>
              <TableCell>
                <div className="grid gap-1.5">
                  {cell(i, 'price', MoneyInput)}
                  {hasSharedPrice && (
                    <div className="flex items-center gap-2">
                      <Badge tone={usesSharedPrice(v.price) ? 'muted' : 'warn'}>
                        {t(
                          usesSharedPrice(v.price)
                            ? 'products.variants.sharedPriceTag'
                            : 'products.variants.customPriceTag',
                        )}
                      </Badge>
                      {!disabled && !usesSharedPrice(v.price) && (
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          className="h-auto p-0 text-xs"
                          onClick={() => set(i, { price: sharedPrice })}
                        >
                          {t('products.variants.resetPrice')}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </TableCell>
              <TableCell>{cell(i, 'compareAtPrice', MoneyInput)}</TableCell>
              {canViewCost && <TableCell>{cell(i, 'cost', MoneyInput)}</TableCell>}
              <TableCell>{cell(i, 'weightGrams', IntegerInput, { maxLength: 7 })}</TableCell>
              <TableCell>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled || gallery.length === 0}
                  aria-label={t('products.variants.imagesFor', {
                    variant: rowLabel(i),
                    count: v.imageIds.length,
                  })}
                  aria-invalid={err(i, 'imageIds') ? true : undefined}
                  onClick={() => setImagesFor(i)}
                >
                  <Images className="size-4" aria-hidden />
                  {v.imageIds.length}
                </Button>
              </TableCell>
              <TableCell>
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={v.isActive}
                  disabled={disabled}
                  aria-label={t('products.variants.activeFor', { variant: rowLabel(i) })}
                  onChange={(e) => set(i, { isActive: e.target.checked })}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={imagesFor != null} onOpenChange={(open) => !open && setImagesFor(null)}>
        <DialogContent closeLabel={t('common.close')}>
          {imagesFor != null && (
            <>
              <div className="grid gap-1 pe-8">
                <DialogTitle>
                  {t('products.variants.imagesTitle', { variant: rowLabel(imagesFor) })}
                </DialogTitle>
                <DialogDescription>{t('products.variants.imagesHint')}</DialogDescription>
              </div>
              <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                {gallery.map((img) => {
                  const chosen = variants[imagesFor].imageIds.includes(img.id);
                  return (
                    <li key={img.id}>
                      <button
                        type="button"
                        aria-pressed={chosen}
                        className={cn(
                          'aspect-square w-full rounded-lg border bg-muted p-1',
                          chosen && 'border-primary ring-2 ring-primary',
                        )}
                        onClick={() => {
                          const ids = variants[imagesFor].imageIds;
                          set(imagesFor, {
                            imageIds: chosen
                              ? ids.filter((x) => x !== img.id)
                              : [...ids, img.id].slice(0, 10),
                          });
                        }}
                      >
                        <img src={img.thumbUrl} alt="" className="size-full object-contain" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="flex justify-end">
                <Button type="button" onClick={() => setImagesFor(null)}>
                  {t('common.done')}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      <BarcodePreviewDialog
        code={previewFor != null ? variants[previewFor]?.barcode : null}
        variantLabel={previewFor != null ? rowLabel(previewFor) : ''}
        productName={productName}
        sku={previewFor != null ? variants[previewFor]?.sku : ''}
        price={previewFor != null ? variants[previewFor]?.price : ''}
        currency={currency}
        onClose={() => setPreviewFor(null)}
      />
    </div>
  );
}
