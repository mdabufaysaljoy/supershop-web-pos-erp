import { PAYMENT_METHOD, validators } from '@supershop/shared';
import { FormField, PlainTextInput } from '@supershop/ui';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { fieldMessage } from '@/lib/i18n';
import { useCreateMethod } from '../hooks';

/** A deliberately small POS-only form: a cashier button needs a name, not gateway configuration. */
export function PosMethodForm({ canEdit }) {
  const { t } = useTranslation();
  const create = useCreateMethod();
  const [name, setName] = useState('');
  const [errors, setErrors] = useState({});

  const submit = async (event) => {
    event.preventDefault();
    const label = name.trim();
    if (!label) return;
    setErrors({});
    try {
      await create.mutateAsync({
        key: validators.toSlug(label),
        label,
        type: 'offline',
      });
      setName('');
    } catch (error) {
      if (error?.code === 'VALIDATION_ERROR')
        setErrors(Object.fromEntries((error.details ?? []).map((d) => [d.path, d.message])));
      if (error?.code === 'CONFLICT') setErrors({ label: 'validation.duplicate' });
    }
  };

  return (
    <form
      className="grid gap-3 rounded-xl border border-dashed bg-muted/30 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
      onSubmit={submit}
      noValidate
    >
      <FormField
        label={t('payments.pos.addLabel')}
        description={t('payments.pos.addHint')}
        error={fieldMessage(t, errors.label ?? errors.key)}
      >
        <PlainTextInput
          maxLength={PAYMENT_METHOD.LABEL_MAX}
          placeholder={t('payments.pos.addPlaceholder')}
          value={name}
          disabled={!canEdit}
          onChange={(event) => setName(event.target.value)}
        />
      </FormField>
      <Button type="submit" disabled={!canEdit || create.isPending || !name.trim()}>
        <Plus className="size-4" aria-hidden />
        {create.isPending ? t('common.saving') : t('payments.pos.addAction')}
      </Button>
    </form>
  );
}
