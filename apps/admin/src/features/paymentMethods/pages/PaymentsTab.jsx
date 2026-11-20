import { PERMISSIONS } from '@supershop/shared';
import { CreditCard, Globe2, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { usePaymentSettings } from '@/features/settings/hooks';
import { useCan } from '@/lib/permissions';
import { GatewayCard } from '../components/GatewayCard';
import { MethodRow } from '../components/MethodRow';
import { PosMethodForm } from '../components/PosMethodForm';
import { usePaymentMethods, useReorderMethods } from '../hooks';

const CHANNEL = {
  pos: { icon: Store },
  online: { icon: Globe2 },
};

/** Settings → Payments: two independent workflows for the counter and online checkout. */
export function PaymentsTab() {
  const { t } = useTranslation();
  const canEdit = useCan()(PERMISSIONS.SETTINGS_PAYMENTS);
  const methods = usePaymentMethods();
  const settings = usePaymentSettings();
  const reorder = useReorderMethods();
  const all = methods.data ?? [];
  const inChannel = (channel) => all.filter((method) => method.channels?.includes(channel));

  /** Swap neighbours inside one channel while still sending the API's complete ordered list. */
  const move = (channel, id, delta) => {
    const visible = inChannel(channel);
    const from = visible.findIndex((method) => method.id === id);
    const target = visible[from + delta];
    if (from < 0 || !target) return;
    const ids = all.map((method) => method.id);
    const a = ids.indexOf(id);
    const b = ids.indexOf(target.id);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    reorder.mutate(ids);
  };

  const posMethods = inChannel('pos');
  const onlineMethods = inChannel('online');

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6">
      <div className="grid gap-4 md:grid-cols-2">
        <ChannelSummary
          channel="pos"
          count={posMethods.length}
          enabled={posMethods.filter((method) => method.enabled).length}
        />
        <ChannelSummary
          channel="online"
          count={onlineMethods.length}
          enabled={onlineMethods.filter((method) => method.enabled).length}
        />
      </div>

      <ChannelCard channel="pos" count={posMethods.length}>
        <PosMethodForm canEdit={canEdit} />
        <MethodList
          channel="pos"
          methods={posMethods}
          canEdit={canEdit}
          loading={methods.isPending}
          onMove={move}
        />
      </ChannelCard>

      <ChannelCard channel="online" count={onlineMethods.length}>
        <div className="rounded-xl border bg-muted/20 p-4">
          <div className="mb-3 flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <CreditCard className="size-4" aria-hidden />
            </span>
            <div className="grid gap-1">
              <h3 className="font-semibold">{t('payments.online.methodsTitle')}</h3>
              <p className="text-sm text-muted-foreground">{t('payments.online.methodsHint')}</p>
            </div>
          </div>
          <MethodList
            channel="online"
            methods={onlineMethods}
            canEdit={canEdit}
            loading={methods.isPending}
            onMove={move}
          />
        </div>
        <GatewayCard settings={settings.data} canEdit={canEdit} />
      </ChannelCard>
    </div>
  );
}

function ChannelSummary({ channel, count, enabled }) {
  const { t } = useTranslation();
  const Icon = CHANNEL[channel].icon;
  return (
    <div className="flex items-center gap-4 rounded-xl border bg-card p-4 shadow-sm">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{t(`payments.${channel}.summaryTitle`)}</p>
        <p className="text-sm text-muted-foreground">{t('payments.summary', { enabled, count })}</p>
      </div>
      <Badge tone={enabled ? 'ok' : 'warn'}>{enabled}</Badge>
    </div>
  );
}

function ChannelCard({ channel, count, children }) {
  const { t } = useTranslation();
  const Icon = CHANNEL[channel].icon;
  return (
    <Card>
      <CardHeader className="border-b pb-5">
        <CardTitle className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg">
            <Icon className="size-5 text-primary" aria-hidden />
            {t(`payments.${channel}.title`)}
          </h2>
          <Badge tone="muted">{count}</Badge>
        </CardTitle>
        <CardDescription>{t(`payments.${channel}.description`)}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">{children}</CardContent>
    </Card>
  );
}

function MethodList({ channel, methods, canEdit, loading, onMove }) {
  const { t } = useTranslation();
  if (loading) return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>;
  if (!methods.length)
    return <p className="text-sm text-muted-foreground">{t(`payments.${channel}.empty`)}</p>;
  return (
    <ul className="grid gap-3">
      {methods.map((method, index) => (
        <MethodRow
          key={method.id}
          method={method}
          channel={channel}
          canEdit={canEdit}
          first={index === 0}
          last={index === methods.length - 1}
          onMove={(id, delta) => onMove(channel, id, delta)}
        />
      ))}
    </ul>
  );
}
