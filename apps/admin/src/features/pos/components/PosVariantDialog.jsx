import { ImageOff, Layers, PackagePlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { fmt } from '@/lib/format';

const optionLabel = (variant) =>
  variant.options?.map((option) => `${option.name}: ${option.value}`).join(' · ') || variant.sku;

export function PosVariantDialog({ product, open, onOpenChange, onSelect }) {
  const { t } = useTranslation();
  if (!product) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t('common.close')} className="max-w-2xl">
        <div className="flex items-start gap-3 pe-8">
          <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted">
            {product.image?.url ? (
              <img src={product.image.url} alt="" className="size-full object-cover" />
            ) : (
              <ImageOff className="size-6 text-muted-foreground/50" aria-hidden />
            )}
          </div>
          <div className="min-w-0">
            <DialogTitle>{t('pos.variantPicker.title')}</DialogTitle>
            <DialogDescription>
              {t('pos.variantPicker.description', { name: product.name })}
            </DialogDescription>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <Layers className="size-4" aria-hidden />
          <span>{t('pos.variantPicker.count', { count: product.variants.length })}</span>
        </div>

        <div className="grid max-h-[55vh] gap-2 overflow-y-auto pe-1 sm:grid-cols-2">
          {product.variants.map((variant) => {
            const label = optionLabel(variant);
            return (
              <button
                key={variant.variantId}
                type="button"
                onClick={() => onSelect(variant)}
                aria-label={t('pos.variantPicker.select', { variant: label, sku: variant.sku })}
                className="group flex items-center gap-3 rounded border bg-card p-3 text-start transition-colors hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded bg-muted">
                  {variant.image?.url ? (
                    <img src={variant.image.url} alt="" className="size-full object-cover" />
                  ) : (
                    <PackagePlus className="size-5 text-muted-foreground" aria-hidden />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{label}</p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                    {variant.sku}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold tabular-nums text-foreground">
                      {fmt.money(variant.price)}
                    </span>
                    <span className="rounded bg-muted px-2 py-0.5 font-medium text-muted-foreground">
                      {t('pos.search.onHand', { count: variant.onHand })}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
