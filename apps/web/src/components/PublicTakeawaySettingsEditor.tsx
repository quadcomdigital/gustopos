import { useEffect, useMemo, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import type { PublicTakeawayConfig } from '@gustopos/shared';
import { CalendarClock, CreditCard, Plus, Trash2 } from 'lucide-react';
import { fetchPublicTakeawayConfig, updatePublicTakeawayConfig } from '../shared/api/client';

const WEEKDAYS: Array<{ id: number; label: string }> = [
  { id: 1, label: 'Lunedì' },
  { id: 2, label: 'Martedì' },
  { id: 3, label: 'Mercoledì' },
  { id: 4, label: 'Giovedì' },
  { id: 5, label: 'Venerdì' },
  { id: 6, label: 'Sabato' },
  { id: 0, label: 'Domenica' },
];

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="space-y-1 text-xs font-bold uppercase tracking-wider text-text-muted">
      <span>{label}</span>
      {children}
      {hint && <span className="block text-[10px] font-medium normal-case tracking-normal text-text-muted">{hint}</span>}
    </label>
  );
}

function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className="w-full min-h-[44px] rounded-lg border border-border px-3 text-sm font-medium text-secondary"
    />
  );
}

/**
 * Tenant-facing "Asporto" settings: pickup schedule for the public calendar and
 * the static Flatpay link stub. The POS and the superadmin config stay intact.
 */
export default function PublicTakeawaySettingsEditor() {
  const [config, setConfig] = useState<PublicTakeawayConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [newClosedDate, setNewClosedDate] = useState('');

  useEffect(() => {
    fetchPublicTakeawayConfig()
      .then(({ config: payload }) => {
        setConfig(payload);
        setError('');
      })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Caricamento non riuscito'))
      .finally(() => setLoading(false));
  }, []);

  const weeklyByDay = useMemo(() => {
    const map = new Map<number, PublicTakeawayConfig['pickup']['weekly'][number]>();
    for (const day of config?.pickup.weekly ?? []) map.set(day.weekday, day);
    return map;
  }, [config]);

  const updatePickup = (patch: Partial<PublicTakeawayConfig['pickup']>) => {
    setConfig((current) =>
      current ? { ...current, pickup: { ...current.pickup, ...patch } } : current,
    );
  };

  const updatePayment = (patch: Partial<PublicTakeawayConfig['payment']>) => {
    setConfig((current) =>
      current ? { ...current, payment: { ...current.payment, ...patch } } : current,
    );
  };

  const updateDay = (weekday: number, patch: Partial<PublicTakeawayConfig['pickup']['weekly'][number]>) => {
    setConfig((current) => {
      if (!current) return current;
      return {
        ...current,
        pickup: {
          ...current.pickup,
          weekly: current.pickup.weekly.map((day) => (day.weekday === weekday ? { ...day, ...patch } : day)),
        },
      };
    });
  };

  const save = async () => {
    if (!config) return;
    if (config.payment.provider === 'flatpay' && !config.payment.linkUrl?.trim()) {
      setError('Inserisci il link Flatpay oppure imposta il provider su “Nessuno”.');
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const { config: saved } = await updatePublicTakeawayConfig(config);
      setConfig(saved);
      setSuccess('Impostazioni asporto aggiornate');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Salvataggio non riuscito');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm text-text-muted">Caricamento impostazioni asporto…</p>;
  if (!config) {
    return (
      <div className="space-y-3">
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error || 'Impostazioni asporto non disponibili.'}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-[44px] rounded-lg border border-border px-4 text-xs font-bold uppercase tracking-wider"
        >
          Riprova
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-bold text-primary uppercase tracking-tight">Asporto e ritiro</h3>
        <p className="text-text-muted text-sm">
          Orari del calendario di ritiro e pagamento Flatpay mostrati nella conferma ordine.
        </p>
      </div>

      {error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      {success && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{success}</p>}

      <section className="space-y-4 rounded-xl border border-border bg-white p-4">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-accent" aria-hidden="true" />
          <h4 className="text-sm font-bold uppercase tracking-wider text-primary">Calendario ritiro</h4>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Field label="Intervallo slot (minuti)">
            <TextInput
              type="number"
              min={5}
              max={120}
              step={5}
              value={config.pickup.slotMinutes}
              onChange={(event) => updatePickup({ slotMinutes: Number(event.target.value) })}
            />
          </Field>
          <Field label="Preavviso minimo (minuti)">
            <TextInput
              type="number"
              min={0}
              max={240}
              step={5}
              value={config.pickup.leadMinutes}
              onChange={(event) => updatePickup({ leadMinutes: Number(event.target.value) })}
            />
          </Field>
          <Field label="Ultimo slot prima della chiusura">
            <TextInput
              type="number"
              min={0}
              max={240}
              step={5}
              value={config.pickup.lastSlotBeforeCloseMinutes}
              onChange={(event) => updatePickup({ lastSlotBeforeCloseMinutes: Number(event.target.value) })}
            />
          </Field>
          <Field label="Giorni prenotabili">
            <TextInput
              type="number"
              min={1}
              max={30}
              value={config.pickup.maxDaysAhead}
              onChange={(event) => updatePickup({ maxDaysAhead: Number(event.target.value) })}
            />
          </Field>
          <Field label="Fuso orario">
            <TextInput
              value={config.pickup.timezone}
              onChange={(event) => updatePickup({ timezone: event.target.value })}
            />
          </Field>
          <label className="flex min-h-[44px] items-center gap-2 self-end text-sm font-semibold text-secondary">
            <input
              type="checkbox"
              checked={config.pickupEtaRequired}
              onChange={(event) => setConfig((current) => current ? { ...current, pickupEtaRequired: event.target.checked } : current)}
              className="h-5 w-5 rounded border-border"
            />
            Orario di ritiro obbligatorio
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Orari settimanali</p>
          <div className="divide-y divide-border rounded-lg border border-border">
            {WEEKDAYS.map((weekday) => {
              const day = weeklyByDay.get(weekday.id) ?? {
                weekday: weekday.id,
                closed: false,
                open: '18:00',
                close: '01:00',
              };
              return (
                <div key={weekday.id} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 px-3 py-2">
                  <span className="text-sm font-semibold text-secondary">{weekday.label}</span>
                  <input
                    type="time"
                    value={day.open}
                    disabled={day.closed}
                    onChange={(event) => updateDay(weekday.id, { open: event.target.value || '18:00' })}
                    className="min-h-[40px] rounded border border-border px-2 text-sm disabled:opacity-40"
                    aria-label={`Apertura ${weekday.label}`}
                  />
                  <input
                    type="time"
                    value={day.close}
                    disabled={day.closed}
                    onChange={(event) => updateDay(weekday.id, { close: event.target.value || '01:00' })}
                    className="min-h-[40px] rounded border border-border px-2 text-sm disabled:opacity-40"
                    aria-label={`Chiusura ${weekday.label}`}
                  />
                  <label className="flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-text-muted">
                    <input
                      type="checkbox"
                      checked={day.closed}
                      onChange={(event) => updateDay(weekday.id, { closed: event.target.checked })}
                      className="h-4 w-4 rounded border-border"
                    />
                    Chiuso
                  </label>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Date chiuse</p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={newClosedDate}
              onChange={(event) => setNewClosedDate(event.target.value)}
              className="min-h-[44px] rounded-lg border border-border px-3 text-sm"
              aria-label="Data chiusa"
            />
            <button
              type="button"
              disabled={!newClosedDate || config.pickup.closedDates.includes(newClosedDate)}
              onClick={() => {
                updatePickup({ closedDates: [...config.pickup.closedDates, newClosedDate].sort() });
                setNewClosedDate('');
              }}
              className="flex min-h-[44px] items-center gap-1 rounded-lg border border-border px-3 text-xs font-bold uppercase tracking-wider disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Aggiungi
            </button>
          </div>
          {config.pickup.closedDates.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {config.pickup.closedDates.map((date) => (
                <span key={date} className="flex items-center gap-2 rounded border border-border px-2 py-1 text-xs tabular-nums">
                  {date}
                  <button
                    type="button"
                    onClick={() => updatePickup({ closedDates: config.pickup.closedDates.filter((entry) => entry !== date) })}
                    className="text-danger"
                    aria-label={`Rimuovi ${date}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-border bg-white p-4">
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-accent" aria-hidden="true" />
          <h4 className="text-sm font-bold uppercase tracking-wider text-primary">Pagamento Flatpay</h4>
        </div>
        <p className="text-xs text-text-muted">
          Stub con link statico: il cliente paga dal link, lo staff verifica sul portale Flatpay e solo dopo può approvare e stampare.
        </p>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Provider">
            <select
              value={config.payment.provider}
              onChange={(event) => updatePayment({ provider: event.target.value as 'none' | 'flatpay' })}
              className="w-full min-h-[44px] rounded-lg border border-border px-3 text-sm font-medium text-secondary"
            >
              <option value="none">Nessuno</option>
              <option value="flatpay">Flatpay (link statico)</option>
            </select>
          </Field>
          <Field label="Etichetta pulsante">
            <TextInput
              value={config.payment.label}
              onChange={(event) => updatePayment({ label: event.target.value })}
              maxLength={60}
            />
          </Field>
          <div className="md:col-span-2">
            <Field label="Link Flatpay" hint="Incolla il link creato dal portale Flatpay. Non viene generato automaticamente.">
              <TextInput
                type="url"
                value={config.payment.linkUrl ?? ''}
                onChange={(event) => updatePayment({ linkUrl: event.target.value.trim() || undefined })}
                placeholder="https://…"
              />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Nota per il cliente">
              <textarea
                value={config.payment.note ?? ''}
                onChange={(event) => updatePayment({ note: event.target.value || undefined })}
                rows={2}
                maxLength={240}
                className="w-full rounded-lg border border-border px-3 py-2 text-sm font-medium text-secondary"
              />
            </Field>
          </div>
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-secondary">
            <input
              type="checkbox"
              checked={config.payment.requireBeforePickup}
              onChange={(event) => updatePayment({ requireBeforePickup: event.target.checked })}
              className="h-5 w-5 rounded border-border"
            />
            Richiedi pagamento verificato prima di approvare/stampare
          </label>
          <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-secondary">
            <input
              type="checkbox"
              checked={config.payment.showOnConfirmation}
              onChange={(event) => updatePayment({ showOnConfirmation: event.target.checked })}
              className="h-5 w-5 rounded border-border"
            />
            Mostra il link nella conferma ordine
          </label>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="min-h-[44px] rounded-lg bg-primary px-5 text-xs font-extrabold uppercase tracking-widest text-white disabled:opacity-50"
        >
          {saving ? 'Salvataggio…' : 'Salva asporto'}
        </button>
        <span className="text-xs text-text-muted">
          La comanda parte solo dopo approvazione staff e pagamento verificato.
        </span>
      </div>
    </div>
  );
}
