import { FormField, PlainTextInput } from '@supershop/ui';
import { CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/features/settings/components/controls';
import { useSaveSettings } from '@/features/settings/hooks';

/** Provider-specific secrets. They are write-only; settings returns only an isSet/masked status. */
const PROVIDER_SECRETS = {
  none: [],
  moyasar: ['payments.moyasar.secretKey', 'payments.moyasar.webhookSecret'],
  stripe: ['payments.stripe.secretKey', 'payments.stripe.webhookSecret'],
};

export function GatewayCard({ settings, canEdit }) {
  const { t } = useTranslation();
  const save = useSaveSettings();
  const [secrets, setSecrets] = useState({});
  const value = (key) => settings?.find((setting) => setting.key === key)?.value;
  const currentGateway = value('payments.gateway') ?? 'none';
  const activeSecrets = PROVIDER_SECRETS[currentGateway] ?? [];
  const configured =
    currentGateway !== 'none' && activeSecrets.every((key) => Boolean(value(key)?.isSet));
  const entered = activeSecrets.filter((key) => secrets[key]?.trim());

  const saveCredentials = async () => {
    if (!entered.length) return;
    await save.mutateAsync(entered.map((key) => ({ key, value: secrets[key].trim() })));
    setSecrets({});
  };

  return (
    <section className="grid gap-5 rounded-xl border bg-muted/20 p-4 sm:p-5">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <ShieldCheck className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{t('payments.gateway.title')}</h3>
          <p className="text-sm text-muted-foreground">{t('payments.gateway.description')}</p>
        </div>
        <Badge tone={configured ? 'ok' : 'warn'}>
          {t(configured ? 'payments.gateway.ready' : 'payments.gateway.notReady')}
        </Badge>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid content-start gap-3 rounded-lg border bg-background p-4">
          <div className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
              1
            </span>
            <h4 className="font-medium">{t('payments.gateway.chooseProvider')}</h4>
          </div>
          <FormField
            label={t('payments.gateway.provider')}
            description={t('payments.gateway.providerHelp')}
          >
            <Select
              value={currentGateway}
              disabled={!canEdit || save.isPending}
              onChange={(event) =>
                save.mutate([{ key: 'payments.gateway', value: event.target.value }])
              }
            >
              <option value="none">{t('payments.gateway.providers.none')}</option>
              <option value="moyasar">{t('payments.gateway.providers.moyasar')}</option>
              <option value="stripe">{t('payments.gateway.providers.stripe')}</option>
            </Select>
          </FormField>
        </div>

        <div className="grid content-start gap-3 rounded-lg border bg-background p-4">
          <div className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
              2
            </span>
            <h4 className="font-medium">{t('payments.gateway.addCredentials')}</h4>
          </div>

          {currentGateway === 'none' ? (
            <p className="text-sm text-muted-foreground">{t('payments.gateway.chooseFirst')}</p>
          ) : (
            <>
              {activeSecrets.map((key) => {
                const field = key.split('.').pop();
                const enteredValue = secrets[key]?.trim() ?? '';
                const publishable = field === 'secretKey' && enteredValue.startsWith('pk_');
                return (
                  <FormField
                    key={key}
                    label={t(`payments.gateway.${field}`)}
                    description={
                      value(key)?.isSet
                        ? t('payments.gateway.stored', { masked: value(key).masked })
                        : t('payments.gateway.notSet')
                    }
                  >
                    <PlainTextInput
                      dir="ltr"
                      autoComplete="off"
                      placeholder={t('payments.gateway.enterNew')}
                      value={secrets[key] ?? ''}
                      disabled={!canEdit}
                      onChange={(event) =>
                        setSecrets((current) => ({ ...current, [key]: event.target.value }))
                      }
                    />
                    {publishable && (
                      <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                        {t('payments.gateway.publishableKeyWarning')}
                      </p>
                    )}
                  </FormField>
                );
              })}
              <Button
                type="button"
                variant="secondary"
                disabled={!canEdit || !entered.length || save.isPending}
                onClick={saveCredentials}
              >
                <KeyRound className="size-4" aria-hidden />
                {t('payments.gateway.saveCredentials')}
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-lg bg-primary/5 p-3 text-sm text-muted-foreground">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span>{t('payments.gateway.activationHint')}</span>
      </div>
    </section>
  );
}
