import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { normalizePublicTakeawayConfig } from '@gustopos/shared';
import { FranksPickupCalendar } from '../../menu/scaffolds/franks/components/FranksPickupCalendar';

const getPublicTakeawayPickupSlots = vi.fn();

vi.mock('../../shared/api/client', () => ({
  getPublicTakeawayPickupSlots: () => getPublicTakeawayPickupSlots(),
}));

const pickup = normalizePublicTakeawayConfig({
  pickup: {
    enabled: true,
    timezone: 'Europe/Rome',
    leadMinutes: 30,
    slotMinutes: 15,
    maxDaysAhead: 3,
    lastSlotBeforeCloseMinutes: 30,
    weekly: [
      { weekday: 0, closed: false, open: '18:00', close: '01:00' },
      { weekday: 1, closed: false, open: '18:00', close: '01:00' },
      { weekday: 2, closed: false, open: '18:00', close: '01:00' },
      { weekday: 3, closed: false, open: '18:00', close: '01:00' },
      { weekday: 4, closed: true, open: '18:00', close: '01:00' },
      { weekday: 5, closed: false, open: '18:00', close: '01:00' },
      { weekday: 6, closed: false, open: '18:00', close: '01:00' },
    ],
    closedDates: [],
  },
}).pickup;

const days = [
  {
    date: '2026-12-02',
    weekday: 3,
    closed: false,
    slots: [
      { iso: '2026-12-02T18:00:00.000Z', time: '19:00', nextDay: false },
      { iso: '2026-12-02T18:15:00.000Z', time: '19:15', nextDay: false },
      { iso: '2026-12-02T23:30:00.000Z', time: '00:30', nextDay: true },
    ],
  },
  {
    date: '2026-12-03',
    weekday: 4,
    closed: true,
    slots: [],
  },
  {
    date: '2026-12-04',
    weekday: 5,
    closed: false,
    slots: [{ iso: '2026-12-04T17:00:00.000Z', time: '18:00', nextDay: false }],
  },
];

describe('Franks pickup calendar', () => {
  beforeEach(() => {
    getPublicTakeawayPickupSlots.mockReset();
    getPublicTakeawayPickupSlots.mockResolvedValue({
      timezone: 'Europe/Rome',
      generatedAt: '2026-12-02T16:00:00.000Z',
      days,
    });
  });

  it('auto-seleziona il primo slot disponibile', async () => {
    const onChange = vi.fn();
    render(
      <FranksPickupCalendar tenantSlug="franks" pickup={pickup} value="" onChange={onChange} />,
    );

    await waitFor(() => expect(onChange).toHaveBeenCalledWith('2026-12-02T18:00:00.000Z'));
  });

  it('disabilita il giovedì e mostra gli slot del giorno scelto', async () => {
    const onChange = vi.fn();
    render(
      <FranksPickupCalendar tenantSlug="franks" pickup={pickup} value="2026-12-02T18:00:00.000Z" onChange={onChange} />,
    );

    await screen.findByText('Gio 3 Dic');
    const thursday = screen.getByRole('button', { name: /Gio 3 Dic/ });
    expect((thursday as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('button', { name: '19:15' })).toBeTruthy();
    expect(screen.getByText('00:30')).toBeTruthy();
  });

  it('cambia slot al click', async () => {
    const onChange = vi.fn();
    render(
      <FranksPickupCalendar tenantSlug="franks" pickup={pickup} value="2026-12-02T18:00:00.000Z" onChange={onChange} />,
    );

    fireEvent.click(await screen.findByRole('button', { name: '19:15' }));
    expect(onChange).toHaveBeenCalledWith('2026-12-02T18:15:00.000Z');
  });
});
