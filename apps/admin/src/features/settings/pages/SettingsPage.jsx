import { PERMISSIONS as P } from '@supershop/shared';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/pages/PageHeader';
import { NotificationsTab } from '@/features/notifications/pages/NotificationsTab';
import { PaymentsTab } from '@/features/paymentMethods/pages/PaymentsTab';
import { PrintingTab } from '@/features/printing/pages/PrintingTab';
import { LoyaltyTab } from '@/features/loyalty/pages/LoyaltyTab';
import { TrackingPage } from '@/features/tracking/pages/TrackingPage';
import { useCan } from '@/lib/permissions';
import { LanguagesTab } from './LanguagesTab';
import { MediaSettingsTab } from './MediaSettingsTab';
import { TaxSettingsTab } from './TaxSettingsTab';

/** Settings tabs are addressable through ?tab= and filtered to the staff member's permissions. */
const TABS = [
  {
    id: 'tax',
    label: 'settings.tabs.tax',
    permission: P.SETTINGS_VIEW,
    Component: TaxSettingsTab,
  },
  {
    id: 'payments',
    label: 'settings.tabs.payments',
    permission: P.SETTINGS_VIEW,
    Component: PaymentsTab,
  },
  {
    id: 'loyalty',
    label: 'settings.tabs.loyalty',
    permission: P.SETTINGS_VIEW,
    Component: LoyaltyTab,
  },
  {
    id: 'printing',
    label: 'settings.tabs.printing',
    permission: P.SETTINGS_VIEW,
    Component: PrintingTab,
  },
  {
    id: 'notifications',
    label: 'settings.tabs.notifications',
    permission: P.SETTINGS_VIEW,
    Component: NotificationsTab,
  },
  {
    id: 'media',
    label: 'settings.tabs.media',
    permission: P.SETTINGS_VIEW,
    Component: MediaSettingsTab,
  },
  {
    id: 'languages',
    label: 'settings.tabs.languages',
    permission: P.SETTINGS_VIEW,
    Component: LanguagesTab,
  },
  {
    id: 'tracking',
    label: 'settings.tabs.tracking',
    permission: P.TRACKING_MANAGE,
    Component: TrackingPage,
    componentProps: { embedded: true },
  },
];

export function SettingsPage() {
  const { t } = useTranslation();
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const tabs = TABS.filter((tab) => can(tab.permission));
  const requested = params.get('tab');
  const resolvedRequest = requested === 'store' ? 'payments' : requested;
  const active = tabs.find((tab) => tab.id === resolvedRequest) ?? tabs[0];
  useEffect(() => {
    if (requested !== active.id) setParams({ tab: active.id }, { replace: true });
  }, [active.id, requested, setParams]);
  const { Component, componentProps } = active;
  return (
    <div className="grid gap-6">
      <PageHeader title={t('settings.title')} description={t('settings.description')} />
      <div role="tablist" aria-label={t('settings.title')} className="flex gap-1 border-b">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={tab.id === active.id}
            onClick={() => setParams({ tab: tab.id })}
            className="-mb-px border-b-2 px-3 py-2 text-sm font-medium aria-selected:border-primary aria-[selected=false]:border-transparent aria-[selected=false]:text-muted-foreground"
          >
            {t(tab.label)}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        <Component {...componentProps} />
      </div>
    </div>
  );
}
