import { DEFAULT_RECEIPT_CONFIG, PRINTING, RECEIPT_LANGUAGES } from '@supershop/shared';
import { FormField, PlainTextInput, QrCode } from '@supershop/ui';
import {
  Building2,
  Check,
  FileText,
  ImageIcon,
  Mail,
  MapPin,
  Phone,
  ReceiptText,
  Settings2,
  Store,
  Upload,
  WalletCards,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArabicPreview } from '@/components/ArabicPreview';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { MediaPickerDialog } from '@/features/media/components/MediaPickerDialog';
import { Checkbox, Select } from '@/features/settings/components/controls';
import { useUpdateReceiptTemplate } from '../resource';

const QR_PREVIEW_PX = 164;
const PAPER_PADDING_MM = 3;

const FIELD_GROUPS = [
  {
    key: 'identity',
    icon: Store,
    fields: ['showShopName', 'showLogo', 'showAddress', 'showPhone', 'showEmail', 'showWebsite'],
  },
  {
    key: 'sale',
    icon: ReceiptText,
    fields: ['showBranch', 'showCashier', 'showCustomer', 'showSku', 'showVatBreakdown'],
  },
  {
    key: 'verification',
    icon: WalletCards,
    fields: ['showVatNumber', 'showQr', 'showOnlineReceipt'],
  },
];

const valueEn = (value) => (typeof value === 'string' ? value : (value?.en ?? ''));

/** The API preview and the real job use the same compiled ESC/POS template. */
export function ReceiptTemplateCard({ template, canEdit }) {
  const { t } = useTranslation();
  const update = useUpdateReceiptTemplate();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [draft, setDraft] = useState({});

  const lang = draft.lang ?? template?.lang ?? DEFAULT_RECEIPT_CONFIG.lang;
  const widthMm = draft.widthMm ?? template?.widthMm ?? DEFAULT_RECEIPT_CONFIG.widthMm;
  const headerEn = draft.headerText ?? valueEn(template?.headerText);
  const footerEn =
    draft.footerText ?? valueEn(template?.footerText ?? DEFAULT_RECEIPT_CONFIG.footerText);
  const fields = { ...DEFAULT_RECEIPT_CONFIG.fields, ...template?.fields, ...draft.fields };
  const savedIdentity = template?.identity ?? DEFAULT_RECEIPT_CONFIG.identity;
  const effectiveIdentity = template?.preview?.shop ?? {};
  const identity = {
    name: draft.identity?.name ?? (valueEn(savedIdentity.name) || effectiveIdentity.name || ''),
    address:
      draft.identity?.address ??
      (valueEn(savedIdentity.address) || effectiveIdentity.address || ''),
    phone: draft.identity?.phone ?? (savedIdentity.phone || effectiveIdentity.phone || ''),
    email: draft.identity?.email ?? (savedIdentity.email || effectiveIdentity.email || ''),
    website: draft.identity?.website ?? (savedIdentity.website || effectiveIdentity.website || ''),
  };
  const logo = draft.logo !== undefined ? draft.logo : (template?.logo ?? null);
  const logoMediaId =
    draft.logoMediaId !== undefined ? draft.logoMediaId : (template?.logoMediaId ?? null);
  const preview = template?.preview ?? {};
  const previewWidth = preview.widthMm ?? template?.widthMm ?? DEFAULT_RECEIPT_CONFIG.widthMm;
  const chars = preview.charsPerLine ?? (previewWidth === 58 ? 32 : 48);
  const hasChanges = Object.keys(draft).length > 0;

  const setIdentity = (key, value) =>
    setDraft((current) => ({
      ...current,
      identity: { ...(current.identity ?? {}), [key]: value },
    }));
  const toggleField = (key, checked) =>
    setDraft((current) => ({
      ...current,
      fields: { ...(current.fields ?? {}), [key]: checked },
    }));

  const handleSave = (event) => {
    event.preventDefault();
    update.mutate(
      {
        lang,
        widthMm: Number(widthMm),
        logoMediaId,
        headerText: headerEn,
        footerText: footerEn,
        identity,
        fields,
      },
      { onSuccess: () => setDraft({}) },
    );
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b bg-muted/20">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ReceiptText className="size-5 text-primary" aria-hidden />
              <h2>{t('printing.receipt.title')}</h2>
            </CardTitle>
            <CardDescription className="mt-1">{t('printing.receipt.description')}</CardDescription>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs font-medium text-emerald-700">
            <Check className="size-3.5" aria-hidden />
            {t('printing.receipt.previewMatchesOutput')}
          </span>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="grid xl:grid-cols-[minmax(0,1fr)_25rem]">
          <form onSubmit={handleSave} className="grid gap-6 p-5 lg:p-6">
            <EditorSection icon={Settings2} title={t('printing.receipt.setupTitle')}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label={t('printing.receipt.language')}>
                  <Select
                    value={lang}
                    disabled={!canEdit}
                    onChange={(event) => setDraft((s) => ({ ...s, lang: event.target.value }))}
                  >
                    {RECEIPT_LANGUAGES.map((value) => (
                      <option key={value} value={value}>
                        {t(`printing.receipt.languages.${value}`)}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField
                  label={t('printing.receipt.paperWidth')}
                  description={t('printing.receipt.paperWidthHelp')}
                >
                  <Select
                    value={widthMm}
                    disabled={!canEdit}
                    onChange={(event) =>
                      setDraft((s) => ({ ...s, widthMm: Number(event.target.value) }))
                    }
                  >
                    {PRINTING.WIDTHS_MM.map((value) => (
                      <option key={value} value={value}>
                        {t('printing.profiles.mm', { mm: value })}
                      </option>
                    ))}
                  </Select>
                </FormField>
              </div>
            </EditorSection>

            <EditorSection icon={Building2} title={t('printing.receipt.identityTitle')}>
              <p className="text-sm text-muted-foreground">
                {t('printing.receipt.identityDescription')}
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <IdentityInput
                  icon={Store}
                  label={t('printing.receipt.shopName')}
                  value={identity.name}
                  disabled={!canEdit}
                  onChange={(value) => setIdentity('name', value)}
                />
                <IdentityInput
                  icon={MapPin}
                  label={t('printing.receipt.shopAddress')}
                  value={identity.address}
                  disabled={!canEdit}
                  onChange={(value) => setIdentity('address', value)}
                />
                <IdentityInput
                  icon={Phone}
                  label={t('printing.receipt.shopPhone')}
                  value={identity.phone}
                  disabled={!canEdit}
                  onChange={(value) => setIdentity('phone', value)}
                />
                <IdentityInput
                  icon={Mail}
                  label={t('printing.receipt.shopEmail')}
                  value={identity.email}
                  disabled={!canEdit}
                  onChange={(value) => setIdentity('email', value)}
                />
                <IdentityInput
                  icon={FileText}
                  label={t('printing.receipt.shopWebsite')}
                  value={identity.website}
                  disabled={!canEdit}
                  onChange={(value) => setIdentity('website', value)}
                />
              </div>
              <div className="rounded-lg border border-dashed p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="grid size-12 place-items-center overflow-hidden rounded-lg bg-muted">
                    {logo?.url ? (
                      <img
                        src={logo.url}
                        alt={logo.alt || t('printing.receipt.logo')}
                        className="max-h-10 object-contain"
                      />
                    ) : (
                      <ImageIcon className="size-5 text-muted-foreground" aria-hidden />
                    )}
                  </div>
                  <div className="min-w-40 flex-1">
                    <p className="text-sm font-medium">{t('printing.receipt.logo')}</p>
                    <p className="text-xs text-muted-foreground">
                      {t('printing.receipt.logoHelp')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!canEdit}
                    onClick={() => setPickerOpen(true)}
                  >
                    <Upload className="me-2 size-4" aria-hidden />
                    {logo ? t('printing.receipt.changeLogo') : t('printing.receipt.chooseLogo')}
                  </Button>
                  {logoMediaId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!canEdit}
                      onClick={() => setDraft((s) => ({ ...s, logoMediaId: null, logo: null }))}
                    >
                      {t('printing.receipt.removeLogo')}
                    </Button>
                  )}
                </div>
              </div>
            </EditorSection>

            <EditorSection icon={FileText} title={t('printing.receipt.messagesTitle')}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <FormField label={t('printing.receipt.headerText')}>
                    <PlainTextInput
                      value={headerEn}
                      disabled={!canEdit}
                      placeholder={t('printing.receipt.headerPlaceholder')}
                      onChange={(event) =>
                        setDraft((s) => ({ ...s, headerText: event.target.value }))
                      }
                    />
                  </FormField>
                  <ArabicPreview
                    label={t('printing.receipt.arabicPreview')}
                    value={template?.headerText}
                  />
                </div>
                <div className="grid gap-2">
                  <FormField label={t('printing.receipt.footerText')}>
                    <PlainTextInput
                      value={footerEn}
                      disabled={!canEdit}
                      placeholder={t('printing.receipt.footerPlaceholder')}
                      onChange={(event) =>
                        setDraft((s) => ({ ...s, footerText: event.target.value }))
                      }
                    />
                  </FormField>
                  <ArabicPreview
                    label={t('printing.receipt.arabicPreview')}
                    value={template?.footerText}
                  />
                </div>
              </div>
            </EditorSection>

            <EditorSection icon={Settings2} title={t('printing.receipt.fieldsTitle')}>
              <div className="grid gap-3 lg:grid-cols-3">
                {FIELD_GROUPS.map((group) => {
                  const Icon = group.icon;
                  return (
                    <div key={group.key} className="rounded-lg border bg-muted/15 p-4">
                      <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                        <Icon className="size-4 text-primary" aria-hidden />
                        {t(`printing.receipt.groups.${group.key}`)}
                      </h4>
                      <div className="grid gap-3">
                        {group.fields.map((key) => (
                          <Checkbox
                            key={key}
                            id={`receipt-field-${key}`}
                            label={t(`printing.receipt.fields.${key}`)}
                            checked={Boolean(fields[key])}
                            disabled={!canEdit}
                            onChange={(event) => toggleField(key, event.target.checked)}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </EditorSection>

            {canEdit && (
              <div className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-xl border bg-background/95 p-3 shadow-lg backdrop-blur">
                <p className="text-sm text-muted-foreground">
                  {hasChanges ? t('printing.receipt.unsaved') : t('printing.receipt.saved')}
                </p>
                <Button type="submit" disabled={update.isPending || !hasChanges}>
                  {t('printing.receipt.saveButton')}
                </Button>
              </div>
            )}
          </form>

          <aside className="border-t bg-slate-950 p-5 xl:border-s xl:border-t-0">
            <div className="sticky top-20 grid gap-3">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="font-semibold text-white">
                  {t('printing.receipt.previewTitle')}
                </span>
                <span>
                  {t('printing.profiles.mm', { mm: previewWidth })} · {chars}{' '}
                  {t('printing.receipt.chars')}
                </span>
              </div>
              <p className="text-xs text-slate-400">{t('printing.receipt.previewHelp')}</p>
              <div
                data-testid="receipt-preview"
                aria-label={t('printing.receipt.previewTitle')}
                className="mx-auto w-full overflow-hidden rounded-sm bg-white text-black shadow-2xl"
                style={{ maxWidth: `${previewWidth}mm`, padding: `${PAPER_PADDING_MM}mm` }}
              >
                {template?.logo?.url && template?.fields?.showLogo !== false && (
                  <img
                    src={template.logo.url}
                    alt={template.logo.alt || t('printing.receipt.logo')}
                    className="mx-auto mb-2 max-h-12 object-contain"
                  />
                )}
                <pre
                  dir="ltr"
                  className="font-mono leading-snug whitespace-pre"
                  style={{
                    fontSize: `calc((${previewWidth}mm - ${PAPER_PADDING_MM * 2}mm) / ${chars} / 0.6)`,
                  }}
                >
                  {(preview.lines ?? []).join('\n')}
                </pre>
                {template?.fields?.showQr !== false && preview.qr && (
                  <div
                    data-testid="receipt-preview-qr"
                    className="mt-3 flex flex-col items-center gap-1"
                  >
                    <QrCode
                      value={preview.qr}
                      size={QR_PREVIEW_PX}
                      title={t('printing.receipt.zatcaQrCaption')}
                    />
                    <span className="text-[10px] text-neutral-500">
                      {t('printing.receipt.zatcaQrCaption')}
                    </span>
                  </div>
                )}
                {template?.fields?.showOnlineReceipt !== false && preview.onlineReceiptUrl && (
                  <div
                    data-testid="receipt-preview-online-qr"
                    className="mt-3 flex flex-col items-center gap-1 border-t border-dashed border-neutral-200 pt-3"
                  >
                    <QrCode
                      value={preview.onlineReceiptUrl}
                      size={QR_PREVIEW_PX}
                      title={t('printing.receipt.onlineReceiptQrCaption')}
                    />
                    <span className="text-center text-[10px] font-semibold text-emerald-700">
                      {t('printing.receipt.onlineReceiptQrCaption')}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
        <MediaPickerDialog
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          onSelect={(media) => {
            if (media)
              setDraft((s) => ({
                ...s,
                logoMediaId: media.id,
                logo: { id: media.id, url: media.url, alt: media.alt ?? '' },
              }));
            setPickerOpen(false);
          }}
        />
      </CardContent>
    </Card>
  );
}

function EditorSection({ icon: Icon, title, children }) {
  return (
    <section className="grid gap-4 rounded-xl border bg-card p-4 shadow-xs">
      <h3 className="flex items-center gap-2 font-semibold">
        <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" aria-hidden />
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function IdentityInput({ icon: Icon, label, value, disabled, onChange }) {
  return (
    <FormField label={label}>
      <div className="relative">
        <Icon
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <PlainTextInput
          className="ps-9"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </FormField>
  );
}
