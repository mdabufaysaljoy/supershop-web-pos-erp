import { Calculator, Save } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Checkbox } from '../components/controls';
import { useSaveSettings, useSettings } from '../hooks';

const valueOf = (settings, key, fallback) =>
  settings.find((setting) => setting.key === key)?.value ?? fallback;
const channelInclusion = (settings, key) => {
  const setting = settings.find((item) => item.key === key);
  return setting?.isDefault
    ? valueOf(settings, 'tax.pricesIncludeVat', true)
    : (setting?.value ?? true);
};

export function TaxSettingsTab() {
  const settings = useSettings('tax');
  if (settings.isPending) return <Skeleton className="h-80" />;
  return <TaxSettingsForm key={JSON.stringify(settings.data)} settings={settings.data ?? []} />;
}

function TaxSettingsForm({ settings }) {
  const { t } = useTranslation();
  const save = useSaveSettings();
  const editable = settings.every((setting) => setting.editable);
  const initial = {
    rate: valueOf(settings, 'tax.vatRateBps', 1500) / 100,
    onlineEnabled: valueOf(settings, 'tax.onlineEnabled', true),
    posEnabled: valueOf(settings, 'tax.posEnabled', true),
    onlineIncluded: channelInclusion(settings, 'tax.onlinePricesIncludeVat'),
    posIncluded: channelInclusion(settings, 'tax.posPricesIncludeVat'),
    vatNumber: valueOf(settings, 'tax.vatNumber', '') ?? '',
  };
  const [form, setForm] = useState(initial);
  const changed = JSON.stringify(form) !== JSON.stringify(initial);
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = (event) => {
    event.preventDefault();
    save.mutate([
      { key: 'tax.vatRateBps', value: Math.round(Number(form.rate) * 100) },
      { key: 'tax.onlineEnabled', value: form.onlineEnabled },
      { key: 'tax.posEnabled', value: form.posEnabled },
      { key: 'tax.onlinePricesIncludeVat', value: form.onlineIncluded },
      { key: 'tax.posPricesIncludeVat', value: form.posIncluded },
      { key: 'tax.vatNumber', value: form.vatNumber.trim() || null },
    ]);
  };

  return (
    <form onSubmit={submit} className="grid gap-6">
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Calculator className="size-5" aria-hidden />
            </div>
            <div>
              <CardTitle>{t('settings.tax.title')}</CardTitle>
              <CardDescription>{t('settings.tax.description')}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-5">
          {!editable && <p className="text-sm text-muted-foreground">{t('settings.readOnly')}</p>}
          <label className="grid max-w-xs gap-1.5 text-sm font-medium">
            {t('settings.tax.rate')}
            <div className="relative">
              <Input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={form.rate}
                disabled={!editable || save.isPending}
                onChange={(event) => set('rate', event.target.value)}
                className="pe-9"
              />
              <span className="absolute end-3 top-2 text-sm text-muted-foreground">%</span>
            </div>
          </label>
          <label className="grid max-w-md gap-1.5 text-sm font-medium">
            {t('settings.tax.vatNumber')}
            <Input
              value={form.vatNumber}
              maxLength={15}
              disabled={!editable || save.isPending}
              placeholder="300000000000003"
              onChange={(event) => set('vatNumber', event.target.value.replace(/\D/g, ''))}
            />
          </label>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {[
          ['online', 'onlineEnabled', 'onlineIncluded'],
          ['pos', 'posEnabled', 'posIncluded'],
        ].map(([channel, enabledKey, includedKey]) => (
          <Card key={channel}>
            <CardHeader>
              <CardTitle className="text-base">{t(`settings.tax.${channel}.title`)}</CardTitle>
              <CardDescription>{t(`settings.tax.${channel}.description`)}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
              <Checkbox
                id={`tax-${channel}-enabled`}
                checked={form[enabledKey]}
                disabled={!editable || save.isPending}
                onChange={(event) => set(enabledKey, event.target.checked)}
                label={t('settings.tax.enabled')}
                description={t('settings.tax.enabledHelp')}
              />
              <Checkbox
                id={`tax-${channel}-included`}
                checked={form[includedKey]}
                disabled={!editable || save.isPending || !form[enabledKey]}
                onChange={(event) => set(includedKey, event.target.checked)}
                label={t('settings.tax.included')}
                description={t('settings.tax.includedHelp')}
              />
            </CardContent>
          </Card>
        ))}
      </div>

      {editable && (
        <div className="flex justify-end">
          <Button type="submit" disabled={!changed || save.isPending || form.rate === ''}>
            <Save className="size-4" aria-hidden />
            {save.isPending ? t('common.saving') : t('settings.tax.save')}
          </Button>
        </div>
      )}
    </form>
  );
}
