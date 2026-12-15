import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('../shared/api/client')>('../shared/api/client')),
  fetchCustomerAddresses: vi.fn().mockResolvedValue([]),
  createCustomerAddress: vi.fn().mockResolvedValue({}),
}));

vi.mock('../shared/api/socket', () => ({
  getSocket: () => ({ connected: true, on: vi.fn(), off: vi.fn(), emit: vi.fn() }),
  disconnectSocket: vi.fn(),
}));

import type { AppData } from '@gustopos/shared';
import POSView from '../components/POSView';
import { useAppStore } from '../store/app-store';

const CAMPIONE_ORDER_ID = 'ord_campione';

const order = {
  id: CAMPIONE_ORDER_ID,
  orderType: 'takeaway' as const,
  table: 'TA-20261204-427866',
  ticketNumber: 'TA-20261204-427866',
  customerName: 'Campione',
  customerPhone: '3331234567',
  items: [],
  total: 16,
  status: 'pending',
  timestamp: '2026-12-04T18:27:12.561Z',
  staffId: 'stf_1',
};

const data = {
  tables: [
    {
      id: 'tbl_v_campione',
      number: 'TA-20261204-427866',
      status: 'occupied',
      isVirtual: true,
    },
  ],
  orders: [order],
  menu: [],
  bomItems: [],
  inventory: [],
} as unknown as AppData;

function renderPos() {
  return render(
    <POSView
      data={data}
      currentStaffId="stf_1"
      currentStaffName="Operatore"
      createOrder={vi.fn()}
      customers={[]}
      onOrderContextChange={vi.fn()}
    />,
  );
}

describe('POS — nuovo conto asporto', () => {
  beforeEach(() => {
    useAppStore.setState({
      posOrderMode: 'takeaway',
      posOrder: { id: CAMPIONE_ORDER_ID, orderType: 'takeaway', table: 'TA-20261204-427866' },
      posTableId: 'tbl_v_campione',
      posTableNumber: 'TA-20261204-427866',
      posLastDineInTableId: '',
      posLastDineInTableNumber: '',
      posCart: [],
      cartStore: {},
      cartContextKey: 'takeaway:TA-20261204-427866',
    });
  });

  it('tap sul modo attivo → Nuovo asporto azzera il cliente precedente', async () => {
    const user = userEvent.setup();
    renderPos();

    // Il conto agganciato mostra il cliente nel riepilogo.
    expect(screen.getAllByText(/Campione/).length).toBeGreaterThan(0);

    const modeButtons = screen
      .getAllByRole('button')
      .filter((button) => button.textContent?.trim() === 'Asporto');
    expect(modeButtons.length).toBeGreaterThan(0);
    await user.click(modeButtons[0]!);

    // Dialog di conferma: "Nuovo asporto" slega e azzera.
    const confirm = await screen.findByRole('button', { name: 'Nuovo asporto' });
    await user.click(confirm);

    expect(useAppStore.getState().posOrder).toBeNull();
    const card = screen
      .getAllByText('Dati asporto')
      .map((node) => node.closest('button'))
      .find((node): node is HTMLButtonElement => node !== null);
    expect(card).toBeTruthy();
    expect(within(card!).queryByText(/Campione/)).toBeNull();
    expect(within(card!).getByText('Cliente non selezionato')).toBeInTheDocument();
  });

  it('con un deep link ?order= non ancora consumato, Nuovo asporto non ri-aggancia il conto', async () => {
    const user = userEvent.setup();
    // Simula il render in cui il deep link è ancora nell'URL (la pulizia del
    // parametro arriva dopo): il conto non deve tornare agganciato da solo.
    render(
      <POSView
        data={data}
        currentStaffId="stf_1"
        currentStaffName="Operatore"
        createOrder={vi.fn()}
        customers={[]}
        initialOrderId={CAMPIONE_ORDER_ID}
        onOrderContextChange={vi.fn()}
      />,
    );

    const modeButtons = screen
      .getAllByRole('button')
      .filter((button) => button.textContent?.trim() === 'Asporto');
    await user.click(modeButtons[0]!);

    const confirm = await screen.findByRole('button', { name: 'Nuovo asporto' });
    await user.click(confirm);

    expect(useAppStore.getState().posOrder).toBeNull();
  });

  it('conto slegato dal mode picker della shell: i campi asporto si azzerano', async () => {
    renderPos();
    expect(screen.getAllByText(/Campione/).length).toBeGreaterThan(0);

    // La shell cambia modalità direttamente nello store (dialog "Modalità
    // Ordine"): il POS resta montato e deve comunque dimenticare il cliente.
    act(() => {
      useAppStore.getState().applyPosContextAction(
        { type: 'switchMode', mode: 'takeaway' },
        data.tables,
      );
    });

    expect(useAppStore.getState().posOrder).toBeNull();
    const card = screen
      .getAllByText('Dati asporto')
      .map((node) => node.closest('button'))
      .find((node): node is HTMLButtonElement => node !== null);
    expect(card).toBeTruthy();
    expect(within(card!).queryByText(/Campione/)).toBeNull();
    expect(within(card!).getByText('Cliente non selezionato')).toBeInTheDocument();
  });

  it('deep link consumato e URL ripulito: Nuovo asporto resta nuovo', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [orderId, setOrderId] = useState<string | null>(CAMPIONE_ORDER_ID);
      return (
        <POSView
          data={data}
          currentStaffId="stf_1"
          currentStaffName="Operatore"
          createOrder={vi.fn()}
          customers={[]}
          initialOrderId={orderId}
          onOrderContextChange={setOrderId}
        />
      );
    }
    render(<Harness />);

    const modeButtons = screen
      .getAllByRole('button')
      .filter((button) => button.textContent?.trim() === 'Asporto');
    await user.click(modeButtons[0]!);

    const confirm = await screen.findByRole('button', { name: 'Nuovo asporto' });
    await user.click(confirm);

    expect(useAppStore.getState().posOrder).toBeNull();
  });
});
