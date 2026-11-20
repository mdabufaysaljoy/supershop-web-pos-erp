import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** Explicit inclusive report period. The parent is updated only after both dates are valid. */
export function DateRangePicker({ active = false, onApply }) {
  const { t } = useTranslation();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const reversed = Boolean(from && to && from > to);
  const ready = Boolean(from && to && !reversed);

  return (
    <div
      className={`flex flex-wrap items-end gap-2 rounded border p-2 ${
        active ? 'border-primary bg-primary/5' : 'bg-muted/40'
      }`}
    >
      <label className="grid gap-1 text-xs font-medium text-muted-foreground">
        {t('analytics.dateRange.from')}
        <input
          type="date"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
          className="h-8 rounded border bg-background px-2 text-xs text-foreground shadow-xs"
        />
      </label>
      <label className="grid gap-1 text-xs font-medium text-muted-foreground">
        {t('analytics.dateRange.to')}
        <input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(event) => setTo(event.target.value)}
          className="h-8 rounded border bg-background px-2 text-xs text-foreground shadow-xs"
        />
      </label>
      <Button
        type="button"
        size="sm"
        variant={active ? 'default' : 'outline'}
        disabled={!ready}
        onClick={() => onApply({ from, to })}
      >
        {t('analytics.dateRange.apply')}
      </Button>
      {reversed && (
        <p role="alert" className="w-full text-xs text-destructive">
          {t('analytics.dateRange.invalid')}
        </p>
      )}
    </div>
  );
}
