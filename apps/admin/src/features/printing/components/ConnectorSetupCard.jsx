import { FormField, PlainTextArea, PlainTextInput } from '@supershop/ui';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox, Select } from '@/features/settings/components/controls';
import { useSaveSettings } from '@/features/settings/hooks';
import { PRINTING } from '@supershop/shared';
import { listPrinters, PRINT_CONNECTOR_ERROR } from '@/lib/printConnector';

/**
 * Settings → Printing, step 1: which local print agent this shop uses (QZ Tray or NanoPrint),
 * whatever that agent needs — QZ Tray's signing certificate and private key; NanoPrint needs
 * nothing — and the shop's 15-digit Saudi VAT number, used to generate ZATCA TLV QR codes on
 * receipts and invoices (P6.4). Receipts and labels are identical whichever agent is chosen.
 */
export function ConnectorSetupCard({
  printingSettings,
  taxSettings,
  status,
  canEdit,
  onDiscoveredPrinters,
}) {
  const { t } = useTranslation();
  const save = useSaveSettings();
  const [certDraft, setCertDraft] = useState(null);
  const [privateKey, setPrivateKey] = useState('');
  const [vatDraft, setVatDraft] = useState(null);
  const [qzState, setQzState] = useState({ checking: false, printers: [], error: null });

  const pVal = (key) => printingSettings?.find((s) => s.key === key)?.value;
  const tVal = (key) => taxSettings?.find((s) => s.key === key)?.value;

  const engine = pVal('printing.engine') ?? 'qz';
  const isQz = engine === 'qz';
  const enabled = Boolean(pVal('printing.enabled'));
  const autoPrint = Boolean(pVal('printing.autoPrintReceipt') ?? true);
  const savedCert = pVal('printing.qzCertificate') ?? '';
  const keyInfo = pVal('printing.qzPrivateKey');
  const savedVat = tVal('tax.vatNumber') ?? '';

  const certValue = certDraft ?? savedCert;
  const vatValue = vatDraft ?? savedVat;

  const handleDetectPrinters = async () => {
    setQzState({ checking: true, printers: [], error: null });
    try {
      const found = await listPrinters();
      const list = Array.isArray(found) ? found : [found].filter(Boolean);
      setQzState({ checking: false, printers: list, error: null });
      onDiscoveredPrinters?.(list);
    } catch (err) {
      setQzState({
        checking: false,
        printers: [],
        error: {
          code: err?.code,
          message:
            err?.code === PRINT_CONNECTOR_ERROR.CLIENT_BLOCKED
              ? null
              : err?.message ||
                t(isQz ? 'printing.qz.unreachable' : 'printing.connector.nanoprintUnreachable'),
        },
      });
    }
  };

  const connectionBlocked = qzState.error?.code === PRINT_CONNECTOR_ERROR.CLIENT_BLOCKED;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>
            <h2>{t('printing.connector.title')}</h2>
          </CardTitle>
          <Badge tone={status?.configured ? 'ok' : 'warn'}>
            {status?.configured ? t('printing.qz.ready') : t('printing.qz.notConfigured')}
          </Badge>
        </div>
        <CardDescription>
          {t(isQz ? 'printing.qz.description' : 'printing.connector.nanoprintDescription')}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <FormField
          label={t('printing.connector.engine')}
          description={t(
            isQz ? 'printing.connector.engineHelpQz' : 'printing.connector.engineHelpNanoprint',
          )}
        >
          <Select
            className="max-w-xs"
            value={engine}
            disabled={!canEdit || save.isPending}
            onChange={(e) => save.mutate([{ key: 'printing.engine', value: e.target.value }])}
          >
            {PRINTING.ENGINES.map((value) => (
              <option key={value} value={value}>
                {t(`printing.connector.engines.${value}`)}
              </option>
            ))}
          </Select>
        </FormField>

        <div className="grid gap-3 sm:grid-cols-2">
          <Checkbox
            id="printing-enabled"
            label={t('printing.qz.enabled')}
            description={t('printing.qz.enabledHelp')}
            checked={enabled}
            disabled={!canEdit || save.isPending}
            onChange={(e) => save.mutate([{ key: 'printing.enabled', value: e.target.checked }])}
          />
          <Checkbox
            id="printing-autoprint"
            label={t('printing.qz.autoPrint')}
            description={t('printing.qz.autoPrintHelp')}
            checked={autoPrint}
            disabled={!canEdit || save.isPending}
            onChange={(e) =>
              save.mutate([{ key: 'printing.autoPrintReceipt', value: e.target.checked }])
            }
          />
        </div>

        <FormField label={t('printing.qz.vatNumber')} description={t('printing.qz.vatNumberHelp')}>
          <div className="flex max-w-md gap-2">
            <PlainTextInput
              dir="ltr"
              placeholder={t('printing.qz.vatNumberPlaceholder')}
              value={vatValue}
              disabled={!canEdit}
              onChange={(e) => setVatDraft(e.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              disabled={!canEdit || vatValue === savedVat || save.isPending}
              onClick={() => {
                save.mutate([{ key: 'tax.vatNumber', value: vatValue.trim() }]);
                setVatDraft(null);
              }}
            >
              {t('common.save')}
            </Button>
          </div>
        </FormField>

        {isQz ? (
          <>
            <FormField
              label={t('printing.qz.certificate')}
              description={t('printing.qz.certificateHelp')}
            >
              <div className="grid gap-2">
                <PlainTextArea
                  dir="ltr"
                  rows={3}
                  className="font-mono text-xs"
                  placeholder={t('printing.qz.certificatePlaceholder')}
                  value={certValue}
                  disabled={!canEdit}
                  onChange={(e) => setCertDraft(e.target.value)}
                />
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!canEdit || certValue === savedCert || save.isPending}
                    onClick={() => {
                      save.mutate([{ key: 'printing.qzCertificate', value: certValue }]);
                      setCertDraft(null);
                    }}
                  >
                    {t('printing.qz.saveCertificate')}
                  </Button>
                </div>
              </div>
            </FormField>

            <FormField
              label={t('printing.qz.privateKey')}
              description={
                keyInfo?.isSet
                  ? t('printing.qz.keyStored', { masked: keyInfo.masked })
                  : t('printing.qz.keyNotSet')
              }
            >
              <div className="flex gap-2">
                <PlainTextInput
                  dir="ltr"
                  autoComplete="off"
                  placeholder={t('printing.qz.privateKeyPlaceholder')}
                  value={privateKey}
                  disabled={!canEdit}
                  onChange={(e) => setPrivateKey(e.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={!canEdit || !privateKey.trim() || save.isPending}
                  onClick={() => {
                    save.mutate([{ key: 'printing.qzPrivateKey', value: privateKey }]);
                    setPrivateKey('');
                  }}
                >
                  {t('common.save')}
                </Button>
              </div>
            </FormField>
          </>
        ) : (
          <p className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
            {t('printing.connector.nanoprintSetup')}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={qzState.checking}
            onClick={handleDetectPrinters}
          >
            {connectionBlocked && <RefreshCw aria-hidden="true" />}
            {t(connectionBlocked ? 'printing.connector.retry' : 'printing.qz.detectPrinters')}
          </Button>
          {qzState.printers.length > 0 && (
            <span className="text-sm text-muted-foreground">
              {t('printing.qz.detectedCount', { count: qzState.printers.length })}:{' '}
              <span dir="ltr" className="font-mono text-xs">
                {qzState.printers.join(', ')}
              </span>
            </span>
          )}
          {qzState.error?.message && (
            <span className="text-sm text-destructive">{qzState.error.message}</span>
          )}
        </div>
        {connectionBlocked && (
          <div
            role="alert"
            className="grid gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-amber-700 dark:text-amber-400"
              />
              <div className="grid gap-1">
                <p className="font-semibold text-foreground">
                  {t('printing.connector.blockedTitle')}
                </p>
                <p className="text-muted-foreground">
                  {t('printing.connector.blockedDescription')}
                </p>
              </div>
            </div>
            <ol className="ms-8 list-decimal space-y-1 text-muted-foreground">
              <li>
                {t(
                  isQz
                    ? 'printing.connector.blockedStepQz'
                    : 'printing.connector.blockedStepNanoprint',
                )}
              </li>
              <li>{t('printing.connector.blockedStepBrowser')}</li>
              <li>{t('printing.connector.blockedStepRetry')}</li>
            </ol>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
