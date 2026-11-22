import { CheckCircle2, FileImage, Gauge, Save, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useSaveSettings, useSettings } from '../hooks';

const DEFAULT_QUALITY = 82;

function qualityTone(value) {
  if (value <= 65) return 'small';
  if (value <= 85) return 'balanced';
  return 'detail';
}

export function MediaSettingsTab() {
  const settings = useSettings('general');
  if (settings.isPending) return <Skeleton className="h-80" />;

  const qualitySetting = settings.data?.find((item) => item.key === 'media.webpQuality');
  return (
    <MediaSettingsForm
      key={qualitySetting?.value ?? DEFAULT_QUALITY}
      initialQuality={qualitySetting?.value ?? DEFAULT_QUALITY}
      editable={Boolean(qualitySetting?.editable)}
    />
  );
}

function MediaSettingsForm({ initialQuality, editable }) {
  const { t } = useTranslation();
  const save = useSaveSettings();
  const [quality, setQuality] = useState(initialQuality);
  const changed = quality !== initialQuality;
  const tone = qualityTone(quality);

  const submit = (event) => {
    event.preventDefault();
    save.mutate([{ key: 'media.webpQuality', value: quality }]);
  };

  return (
    <form onSubmit={submit} className="grid gap-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <FileImage className="size-5" aria-hidden />
              </div>
              <div>
                <CardTitle>{t('settings.media.title')}</CardTitle>
                <CardDescription>{t('settings.media.description')}</CardDescription>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="size-3.5" aria-hidden />
              {t('settings.media.active')}
            </span>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">{t('settings.media.inputLabel')}</p>
            <p className="mt-1 text-sm font-semibold">{t('settings.media.inputValue')}</p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">{t('settings.media.outputLabel')}</p>
            <p className="mt-1 text-sm font-semibold">{t('settings.media.outputValue')}</p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">{t('settings.media.privacyLabel')}</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
              <ShieldCheck className="size-4 text-emerald-600" aria-hidden />
              {t('settings.media.privacyValue')}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Gauge className="size-4" aria-hidden />
            </div>
            <div>
              <CardTitle className="text-base">{t('settings.media.qualityTitle')}</CardTitle>
              <CardDescription>{t('settings.media.qualityDescription')}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-5">
          {!editable && (
            <p className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
              {t('settings.readOnly')}
            </p>
          )}
          <div className="flex items-end justify-between gap-4">
            <div>
              <label htmlFor="media-webp-quality" className="text-sm font-medium">
                {t('settings.media.qualityLabel')}
              </label>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(`settings.media.qualityTone.${tone}`)}
              </p>
            </div>
            <output
              htmlFor="media-webp-quality"
              className="rounded-lg bg-primary/10 px-3 py-1.5 text-lg font-bold text-primary"
            >
              {quality}%
            </output>
          </div>
          <input
            id="media-webp-quality"
            type="range"
            min="50"
            max="95"
            step="1"
            value={quality}
            disabled={!editable || save.isPending}
            onChange={(event) => setQuality(Number(event.target.value))}
            className="h-2 w-full cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"
          />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{t('settings.media.smallerFiles')}</span>
            <span>{t('settings.media.sharperImages')}</span>
          </div>
          <p className="rounded-md border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-muted-foreground">
            {t('settings.media.futureUploadsNote')}
          </p>
          {editable && (
            <div className="flex justify-end">
              <Button type="submit" disabled={!changed || save.isPending}>
                <Save className="size-4" aria-hidden />
                {save.isPending ? t('common.saving') : t('settings.media.save')}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </form>
  );
}
