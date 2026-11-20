import { PERMISSIONS } from '@supershop/shared';
import { CheckCircle2, CircleAlert, Printer, ReceiptText, Zap } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings } from '@/features/settings/hooks';
import { useCan } from '@/lib/permissions';
import { LabelTemplateCard } from '../components/LabelTemplateCard';
import { PrinterProfilesCard } from '../components/PrinterProfilesCard';
import { ConnectorSetupCard } from '../components/ConnectorSetupCard';
import { ReceiptTemplateCard } from '../components/ReceiptTemplateCard';
import { usePrinters, usePrintingStatus, usePrintingTemplates } from '../resource';

/**
 * Settings → Printing (P6.4), read top to bottom as the three things a shop actually has to do:
 *   1. let this computer talk to the printers (QZ Tray or NanoPrint, and whatever it needs);
 *   2. tell it which printers are here and what paper is in them;
 *   3. say what a receipt and a barcode label should say.
 * Each step shows whether it is done, so a half-set-up shop can see where it stopped.
 */
export function PrintingTab() {
  const { t } = useTranslation();
  const canEdit = useCan()(PERMISSIONS.SETTINGS_PRINTING);
  const status = usePrintingStatus();
  const printingSettings = useSettings('printing');
  const taxSettings = useSettings('tax');
  const generalSettings = useSettings('general');
  const profiles = usePrinters();
  const templates = usePrintingTemplates();
  const [discoveredPrinters, setDiscoveredPrinters] = useState([]);

  const shopName = generalSettings.data?.find((s) => s.key === 'store.name')?.value ?? 'Supershop';
  const printerCount = profiles.data?.length ?? 0;
  const engine = status.data?.engine ?? 'qz';

  return (
    <div className="grid gap-6">
      <div className="overflow-hidden rounded-2xl border bg-gradient-to-br from-slate-950 via-slate-900 to-primary/80 p-6 text-white shadow-sm">
        <div className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-2xl">
            <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold">
              <Printer className="size-3.5" aria-hidden />
              {t('printing.workspaceBadge')}
            </span>
            <h2 className="text-2xl font-bold tracking-tight">{t('printing.workspaceTitle')}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">{t('printing.intro')}</p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Summary
              icon={Zap}
              label={t('printing.summary.connector')}
              value={t(`printing.connector.engines.${engine}`)}
              ok={Boolean(status.data?.configured)}
            />
            <Summary
              icon={Printer}
              label={t('printing.summary.printers')}
              value={String(printerCount)}
              ok={printerCount > 0}
            />
            <Summary
              icon={ReceiptText}
              label={t('printing.summary.template')}
              value={templates.data ? t('printing.summary.ready') : t('printing.summary.pending')}
              ok={Boolean(templates.data)}
            />
          </div>
        </div>
      </div>

      <Step
        n={1}
        title={t('printing.steps.connect')}
        hint={t(
          engine === 'nanoprint'
            ? 'printing.steps.connectHintNanoprint'
            : 'printing.steps.connectHint',
        )}
        done={Boolean(status.data?.configured)}
        pending={status.isPending}
      >
        <ConnectorSetupCard
          printingSettings={printingSettings.data}
          taxSettings={taxSettings.data}
          status={status.data}
          canEdit={canEdit}
          onDiscoveredPrinters={setDiscoveredPrinters}
        />
      </Step>

      <Step
        n={2}
        title={t('printing.steps.printers')}
        hint={t('printing.steps.printersHint')}
        done={printerCount > 0}
        pending={profiles.isPending}
      >
        <PrinterProfilesCard
          profiles={profiles.data ?? []}
          discoveredPrinters={discoveredPrinters}
          canEdit={canEdit}
        />
      </Step>

      <Step
        n={3}
        title={t('printing.steps.layout')}
        hint={t('printing.steps.layoutHint')}
        done={Boolean(templates.data)}
        pending={templates.isPending}
      >
        <div className="grid gap-6">
          <ReceiptTemplateCard template={templates.data?.receipt} canEdit={canEdit} />
          <LabelTemplateCard
            template={templates.data?.label}
            shopName={shopName}
            canEdit={canEdit}
          />
        </div>
      </Step>
    </div>
  );
}

/** One step of the set-up, numbered, with a plain line about what it is for and whether it is done. */
function Step({ n, title, hint, done, pending, children }) {
  const { t } = useTranslation();
  return (
    <section className="grid gap-4 rounded-2xl border bg-muted/10 p-4 lg:p-5">
      <header className="flex flex-wrap items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-sm font-bold text-primary-foreground shadow-sm">
          {n}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
        </div>
        {!pending &&
          (done ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="size-3.5" aria-hidden />
              {t('printing.steps.done')}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
              <CircleAlert className="size-3.5" aria-hidden />
              {t('printing.steps.todo')}
            </span>
          ))}
      </header>
      {children}
    </section>
  );
}

function Summary({ icon: Icon, label, value, ok }) {
  return (
    <div className="min-w-28 rounded-xl border border-white/10 bg-white/10 p-3 backdrop-blur">
      <div className="flex items-center justify-between gap-2 text-slate-300">
        <Icon className="size-4" aria-hidden />
        <span className={`size-2 rounded-full ${ok ? 'bg-emerald-400' : 'bg-amber-400'}`} />
      </div>
      <p className="mt-3 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
        {label}
      </p>
      <p className="mt-0.5 max-w-32 truncate text-sm font-semibold" title={value}>
        {value}
      </p>
    </div>
  );
}
