import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PublicTakeawayPickupConfig } from '@gustopos/shared';
import { CalendarClock, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { getPublicTakeawayPickupSlots } from '../../../../shared/api/client';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fbda1b] focus-visible:ring-offset-2';

const IT_DAYS = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
const IT_MONTHS = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];

function formatSelected(iso: string, timeZone: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('it-IT', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date).replace(/^\w/, (char) => char.toUpperCase());
}

function dayLabel(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const value = new Date(year, month - 1, day);
  return `${IT_DAYS[value.getDay()]} ${day} ${IT_MONTHS[month - 1]}`;
}

/**
 * Franks pickup calendar. Slots come from the server (timezone, lead time,
 * closures), so the browser never invents availability. It lives inline in the
 * confirmation sheet: no nested modal, no native datetime-local control.
 */
export function FranksPickupCalendar({
  tenantSlug,
  pickup,
  value,
  onChange,
}: {
  tenantSlug: string;
  pickup: PublicTakeawayPickupConfig;
  value: string;
  onChange: (iso: string) => void;
}) {
  const [days, setDays] = useState<Awaited<ReturnType<typeof getPublicTakeawayPickupSlots>>['days']>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const stripRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    if (!tenantSlug || !pickup.enabled) {
      setDays([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    void getPublicTakeawayPickupSlots(tenantSlug)
      .then((payload) => {
        if (!cancelled) setDays(payload.days);
      })
      .catch((loadError) => {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Orari di ritiro non disponibili');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tenantSlug, pickup.enabled]);

  useEffect(() => load(), [load, reloadKey]);

  const selectedDay = useMemo(
    () => days.find((day) => day.slots.some((slot) => slot.iso === value)) ?? null,
    [days, value],
  );
  const selectedLabel = value ? formatSelected(value, pickup.timezone) : 'Scegli un orario';

  // Keep the selected day visible in the horizontal strip; without this the
  // user lands on “Giovedì chiuso” while “Mercoledì” is already selected.
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || !selectedDay) return;
    const target = strip.querySelector<HTMLElement>(`[data-pickup-day="${selectedDay.date}"]`);
    if (target && typeof strip.scrollTo === 'function') {
      strip.scrollTo({
        left: Math.max(0, target.offsetLeft - 8),
        behavior: 'smooth',
      });
    }
  }, [selectedDay]);

  // Auto-select the first bookable slot once, so a required pickup time never
  // blocks the CTA before the guest has even seen the calendar.
  useEffect(() => {
    if (loading || value || days.length === 0) return;
    const first = days.find((day) => day.slots.length > 0)?.slots[0];
    if (first) onChange(first.iso);
  }, [days, loading, onChange, value]);

  const firstAvailable = days.find((day) => day.slots.length > 0)?.slots[0];

  return (
    <section
      className="border-2 bg-white p-3"
      style={{ borderColor: 'var(--brand-ink)' }}
      aria-label="Scegli l'orario di ritiro"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.16em]" style={{ color: 'var(--brand-muted)' }}>
            Ritiro
          </p>
          <p className="display mt-0.5 text-xl font-black uppercase leading-none" style={{ color: 'var(--brand-ink)' }}>
            {selectedLabel}
          </p>
        </div>
        <CalendarClock className="h-5 w-5 flex-none" style={{ color: 'var(--brand-ink)' }} aria-hidden="true" />
      </div>

      {pickup.enabled && firstAvailable && (
        <button
          type="button"
          onClick={() => onChange(firstAvailable.iso)}
          className={`mt-3 flex min-h-[38px] w-full items-center justify-between border-2 px-3 text-[10px] font-black uppercase tracking-[0.14em] ${FOCUS_RING}`}
          style={{
            borderColor: 'var(--brand-ink)',
            backgroundColor: value === firstAvailable.iso ? 'var(--brand-accent)' : '#fff',
            color: 'var(--brand-ink)',
          }}
        >
          Prima disponibile
          <span className="tabular-nums">{firstAvailable.time}{firstAvailable.nextDay ? ' +1' : ''}</span>
        </button>
      )}

      {loading ? (
        <div className="mt-3 space-y-2" role="status" aria-live="polite">
          <span className="sr-only">Caricamento orari di ritiro…</span>
          <div className="flex gap-2 overflow-hidden">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-16 w-[72px] flex-none animate-pulse bg-black/10" />
            ))}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="h-10 animate-pulse bg-black/10" />
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="mt-3 border-2 border-black/20 p-3">
          <p className="text-xs leading-5 text-black/65">{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className={`mt-2 flex min-h-[38px] items-center gap-2 border-2 border-black px-3 text-[10px] font-black uppercase tracking-[0.14em] ${FOCUS_RING}`}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Riprova
          </button>
        </div>
      ) : days.length === 0 ? (
        <p className="mt-3 border-2 border-black/20 p-3 text-xs leading-5 text-black/65">
          Nessun orario di ritiro disponibile. Contatta il locale.
        </p>
      ) : (
        <>
          <div className="mt-3 flex items-center gap-1">
            <button
              type="button"
              onClick={() => stripRef.current?.scrollBy({ left: -160, behavior: 'smooth' })}
              className={`grid h-8 w-6 flex-none place-items-center text-black/45 hover:text-black ${FOCUS_RING}`}
              aria-label="Giorni precedenti"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <div ref={stripRef} className="franks-no-scrollbar flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1">
              {days.map((day) => {
                const selected = selectedDay?.date === day.date;
                const firstSlot = day.slots[0];
                return (
                  <button
                    key={day.date}
                    type="button"
                    data-pickup-day={day.date}
                    disabled={day.closed || day.slots.length === 0}
                    onClick={() => firstSlot && onChange(firstSlot.iso)}
                    aria-pressed={selected}
                    className={`flex min-h-[64px] w-[68px] flex-none flex-col items-center justify-center border-2 px-1 text-center disabled:cursor-not-allowed disabled:opacity-35 ${FOCUS_RING}`}
                    style={{
                      borderColor: 'var(--brand-ink)',
                      backgroundColor: selected ? 'var(--brand-ink)' : '#fff',
                      color: selected ? '#fff' : 'var(--brand-ink)',
                    }}
                  >
                    <span className="text-[9px] font-black uppercase tracking-[0.08em]">
                      {dayLabel(day.date)}
                    </span>
                    <span className="display mt-1 text-lg font-black leading-none">
                      {day.closed ? 'Chiuso' : firstSlot ? firstSlot.time : '—'}
                    </span>
                    {firstSlot?.nextDay && <span className="text-[8px] font-bold uppercase">+1</span>}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => stripRef.current?.scrollBy({ left: 160, behavior: 'smooth' })}
              className={`grid h-8 w-6 flex-none place-items-center text-black/45 hover:text-black ${FOCUS_RING}`}
              aria-label="Giorni successivi"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-2" role="group" aria-label="Orari disponibili">
            {(selectedDay?.slots.length ? selectedDay.slots : days.find((day) => day.slots.length > 0)?.slots ?? []).map((slot) => {
              const selected = value === slot.iso;
              return (
                <button
                  key={slot.iso}
                  type="button"
                  onClick={() => onChange(slot.iso)}
                  aria-pressed={selected}
                  className={`min-h-[42px] border-2 text-sm font-black tabular-nums transition-colors ${FOCUS_RING}`}
                  style={{
                    borderColor: 'var(--brand-ink)',
                    backgroundColor: selected ? 'var(--brand-accent)' : '#fff',
                    color: 'var(--brand-ink)',
                  }}
                >
                  {slot.time}
                  {slot.nextDay && <span className="ml-0.5 text-[9px] align-top">+1</span>}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-black/45">
            Orari in {pickup.timezone} · ultimo ritiro {pickup.lastSlotBeforeCloseMinutes} min prima della chiusura
          </p>
        </>
      )}
    </section>
  );
}
