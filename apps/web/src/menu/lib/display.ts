/** Pure display helpers shared by every shell/scaffold. */

export function formatPrice(currency: string, value: number): string {
  const code = currency.trim().toUpperCase() || 'EUR';
  try {
    return new Intl.NumberFormat(code === 'EUR' ? 'it-IT' : 'en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    // Unknown ISO code: keep a deterministic fallback instead of throwing.
    return `${code} ${value.toFixed(2)}`;
  }
}

const ICON_BY_KEY: Record<string, string> = {
  antipast: '🥗',
  dolc: '🍰',
  bevand: '🥤',
  drink: '🍹',
  vino: '🍷',
  primi: '🍝',
  second: '🍖',
};

export function categoryEmoji(name: string): string {
  const key = name.toLowerCase();
  for (const [needle, emoji] of Object.entries(ICON_BY_KEY)) {
    if (key.includes(needle)) return emoji;
  }
  return '🍽️';
}

const IT_MONTHS = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
const IT_DAYS = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];

/** Formats a `datetime-local` value as "Lun 5 Mag, 19:30". */
export function formatDatetimeLocal(value: string): string {
  const [datePart, timePart] = value.split('T');
  if (!datePart || !timePart) return value;
  const [y, m, d] = datePart.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return `${IT_DAYS[date.getDay()]} ${d} ${IT_MONTHS[m - 1]}, ${timePart}`;
}

/** Formats an ISO pickup instant in the venue timezone. */
export function formatPickupEta(value: string, timeZone = 'Europe/Rome'): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('it-IT', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date).replace(/^\w/, (char) => char.toUpperCase());
}
