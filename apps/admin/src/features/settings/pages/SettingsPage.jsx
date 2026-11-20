import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/pages/PageHeader';
import { NotificationsTab } from '@/features/notifications/pages/NotificationsTab';
import { PaymentsTab } from '@/features/paymentMethods/pages/PaymentsTab';
import { PrintingTab } from '@/features/printing/pages/PrintingTab';
import { LoyaltyTab } from '@/features/loyalty/pages/LoyaltyTab';
import { LanguagesTab } from './LanguagesTab';

/** Settings tabs are addressable through ?tab=. Unknown and retired tabs open Payments. */
const TABS = [
  {
    id: 'payments',
    label: 'settings.tabs.payments',
    Component: PaymentsTab,
  },
  {
    id: 'loyalty',
    label: 'settings.tabs.loyalty',
    Component: LoyaltyTab,
  },
  {
    id: 'printing',
    label: 'settings.tabs.printing',
    Component: PrintingTab,
  },
  {
    id: 'notifications',
    label: 'settings.tabs.notifications',
    Component: NotificationsTab,
  },
  {
    id: 'languages',
    label: 'settings.tabs.languages',
    Component: LanguagesTab,
  },
];

export function SettingsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const active = TABS.find((tab) => tab.id === requested) ?? TABS[0];
  useEffect(() => {
    if (requested !== active.id) setParams({ tab: active.id }, { replace: true });
  }, [active.id, requested, setParams]);
  const { Component } = active;
  return (
    <div className="grid gap-6">
      <PageHeader title={t('settings.title')} description={t('settings.description')} />
      <div role="tablist" aria-label={t('settings.title')} className="flex gap-1 border-b">
        {TABS.map((tab) => (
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
        <Component />
      </div>
    </div>
  );
}
