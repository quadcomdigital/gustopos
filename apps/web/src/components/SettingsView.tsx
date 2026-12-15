import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  defaultUiSettings,
  type DispatchPrintJobRequest,
  type ModuleKey,
  type PaymentKind,
  type PaymentMethod,
  type PrintJob,
  type RefundPaymentResponse,
  type StaffAdmin,
  type Table,
  type UiSettings,
  type TableCreateRequest,
  type TableBulkCreateRequest,
  type TableUpdateRequest,
} from '@gustopos/shared';
import StaffView from './StaffView';
import PaymentsView from './PaymentsView';
import TablesManagementView from './TablesManagementView';
import PrintBridgesPanel from './print/PrintBridgesPanel';
import PrintProfilesPanel from './print/PrintProfilesPanel';
import PrintStationsManager from './print/PrintStationsManager';
import PrintSettingsSection from './print/PrintSettingsSection';
import PrintOpsSection from './print/PrintOpsSection';
import ConfirmDialog from './ConfirmDialog';
import PublicMenuDesignEditor from './PublicMenuDesignEditor';
import PublicTakeawaySettingsEditor from './PublicTakeawaySettingsEditor';
import NotificationSettingsPanel from './notifications/NotificationSettingsPanel';
import { useAppStore } from '../store/app-store';
import { usePermission } from '../shared/authz/usePermission';
import { useTerminalProfile } from '../hooks/useTerminalProfile';

interface SettingsViewProps {
  settings: UiSettings;
  staff: StaffAdmin[];
  loading: boolean;
  payments: Parameters<typeof PaymentsView>[0]['payments'];
  onRefreshSettings: () => Promise<void>;
  onUpdateSettings: (payload: UiSettings) => Promise<void>;
  onUpdatePrintingSettings: (payload: { printing: Partial<UiSettings['printing']> }) => Promise<void>;
  onRefreshStaff: Parameters<typeof StaffView>[0]['onRefresh'];
  onCreateStaff: Parameters<typeof StaffView>[0]['onCreate'];
  onUpdateStaff: Parameters<typeof StaffView>[0]['onUpdate'];
  onResetStaffPin: Parameters<typeof StaffView>[0]['onResetPin'];
  onSetStaffActive: Parameters<typeof StaffView>[0]['onSetActive'];
  onRefreshPayments: Parameters<typeof PaymentsView>[0]['onRefresh'];
  onRefundPayment: (id: string, payload: { amount?: number; reason: string; notes?: string }) => Promise<RefundPaymentResponse>;
  printJobs: PrintJob[];
  onRefreshPrintJobs: () => Promise<void>;
  onDispatchPrintJob: (id: string, payload?: DispatchPrintJobRequest) => Promise<void>;
  tables: Table[];
  onRefreshTables: () => Promise<void>;
  onCreateTable: (payload: TableCreateRequest) => Promise<void>;
  onBulkCreateTables: (payload: TableBulkCreateRequest) => Promise<void>;
  onUpdateTable: (id: string, payload: TableUpdateRequest) => Promise<void>;
  onDeleteTable: (id: string) => Promise<void>;
}

function parseHexColor(hex: string): { r: number; g: number; b: number } {
  const normalized = hex.replace('#', '');
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
}

function channelToLinear(value: number): number {
  const srgb = value / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const { r, g, b } = parseHexColor(hex);
  const lr = channelToLinear(r);
  const lg = channelToLinear(g);
  const lb = channelToLinear(b);
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = luminance(fgHex);
  const l2 = luminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export default function SettingsView({
  settings,
  staff,
  loading,
  payments,
  onRefreshSettings,
  onUpdateSettings,
  onUpdatePrintingSettings,
  onRefreshStaff,
  onCreateStaff,
  onUpdateStaff,
  onResetStaffPin,
  onSetStaffActive,
  onRefreshPayments,
  onRefundPayment,
  printJobs,
  onRefreshPrintJobs,
  onDispatchPrintJob,
  tables,
  onRefreshTables: _onRefreshTables,
  onCreateTable,
  onBulkCreateTables,
  onUpdateTable,
  onDeleteTable,
}: SettingsViewProps) {
  const enabledModules = useAppStore((state) => state.enabledModules);
  const storeError = useAppStore((state) => state.error);
  const printBridges = useAppStore((state) => state.printBridges);
  const { can } = usePermission();
  const terminal = useTerminalProfile();
  const [activeTab, setActiveTab] = useState<'theme' | 'staff' | 'printing' | 'tables' | 'menu' | 'takeaway' | 'notifications'>('theme');
  const [draft, setDraftInternal] = useState<UiSettings>(settings);
  const isDirtyRef = useRef(false);
  const setDraft = useCallback<typeof setDraftInternal>((value) => {
    isDirtyRef.current = true;
    setDraftInternal(value);
  }, []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [printingSuccess, setPrintingSuccess] = useState('');
  // Spegnere il protocollo ferma OGNI ticket: va confermato, non scoperto
  // dopo la prima comanda che non arriva in cucina.
  const [confirmDisablePrinting, setConfirmDisablePrinting] = useState(false);
  // Printing sections: setup (what makes the configurations work) · operations
  // (runtime) · advanced (receipt layout).
  const [printingSection, setPrintingSection] = useState<'setup' | 'ops' | 'advanced'>('setup');
  // A bridge card handed its bridge over to the configuration editor.
  const [routingFocus, setRoutingFocus] = useState<{ bridgeId: string } | null>(null);
  const idPrefix = useId();
  const fieldId = (key: string) => `${idPrefix}-${key}`;

  useEffect(() => {
    if (!isDirtyRef.current) {
      setDraftInternal(settings);
    }
  }, [settings]);

  const hasModule = (moduleKey: ModuleKey) => enabledModules.includes(moduleKey);
  const staffEnabled = hasModule('kitchen');
  const tablesEnabled = hasModule('kitchen');
  const printingEnabled = hasModule('printing');
  const analyticsEnabled = hasModule('analytics');
  const publicMenuEnabled = hasModule('public_menu');
  const publicTakeawayEnabled = hasModule('public_takeaway');

  const checks = useMemo(
    () => [
      {
        label: 'textMain su bg',
        ratio: contrastRatio(draft.theme.textMain, draft.theme.bg),
        min: 4.5,
      },
      {
        label: 'textMuted su bg',
        ratio: contrastRatio(draft.theme.textMuted, draft.theme.bg),
        min: 3,
      },
      {
        label: 'bianco su primary',
        ratio: contrastRatio('#ffffff', draft.theme.primary),
        min: 4.5,
      },
      {
        label: 'bianco su accent',
        ratio: contrastRatio('#ffffff', draft.theme.accent),
        min: 4.5,
      },
    ],
    [draft],
  );

  const invalidChecks = checks.filter((entry) => entry.ratio < entry.min);

  const applyReset = () => {
    // Solo i colori: il vecchio reset sostituiva tutto il draft (nome, logo,
    // footer, auto-print) e il salvataggio successivo cancellava anche quelli.
    setDraft((prev) => ({ ...prev, theme: defaultUiSettings.theme }));
    setError('');
  };

  const displayError = error || storeError;

  const save = async () => {
    if (invalidChecks.length > 0 && activeTab === 'theme') {
      setError('Contrasto insufficiente: correggi i colori prima di salvare.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onUpdateSettings(draft);
      isDirtyRef.current = false;
      await onRefreshSettings();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Salvataggio impostazioni fallito');
    } finally {
      setSaving(false);
    }
  };

  const validatePrintingDraft = (): string | null => {
    // Mirror backend validatePrintingSettings() to avoid "silent" 400s.
    if (draft.printing.protocol === 'escpos') {
      if (draft.printing.logoMode === 'bitmap' && !draft.printing.logoBitmap) {
        return 'Modalità logo bitmap richiede di caricare un logo (sezione Layout scontrino).';
      }
    }
    return null;
  };

  const requestSavePrinting = async () => {
    if (draft.printing.protocol === 'disabled' && settings.printing.protocol === 'escpos') {
      setConfirmDisablePrinting(true);
      return;
    }
    await savePrinting();
  };

  const savePrinting = async () => {
    const validationError = validatePrintingDraft();
    if (validationError) {
      setError(validationError);
      setPrintingSuccess('');
      return;
    }

    setSaving(true);
    setError('');
    setPrintingSuccess('');
    try {
      await onUpdatePrintingSettings({ printing: draft.printing });
      isDirtyRef.current = false;
      await onRefreshSettings();
      setPrintingSuccess('Configurazione stampa salvata con successo');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Salvataggio configurazione stampa fallito');
    } finally {
      setSaving(false);
    }
  };

  if (!can('settingsUpdate')) {
    return (
      <div className="space-y-8">
        <div className="bg-white border border-border rounded-xl p-5">
          <h2 className="text-2xl font-bold text-primary tracking-tight uppercase">Impostazioni Globali</h2>
          <p className="text-text-muted text-sm font-medium mt-2">Non hai i permessi per accedere alle impostazioni.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="bg-white border border-border rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-primary uppercase tracking-wider">Terminale</h3>
          <span className={`badge ${terminal.isTouchTerminal ? 'badge-info' : 'badge-success'}`}>
            {terminal.isTouchTerminal ? 'touch' : 'mouse'}
          </span>
        </div>
        <p className="text-text-muted text-xs font-medium mt-1 tabular-nums">
          Schermo {terminal.screenWidth}×{terminal.screenHeight} · finestra {terminal.innerWidth}×{terminal.innerHeight} ·
          DPR {terminal.devicePixelRatio} · {terminal.monitorClass}
          {terminal.standalonePwa ? ' · PWA' : ''}
        </p>
      </div>

      <div className="bg-white border border-border rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-2xl font-bold text-primary tracking-tight uppercase">Impostazioni Globali</h2>
          <p className="text-text-muted text-sm font-medium">Theme, staff e stampa condivisi per tutto il locale</p>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-border pb-3">
          <button
            onClick={() => setActiveTab('theme')}
            className={`px-3 py-2 rounded text-xs font-bold uppercase tracking-wider ${
              activeTab === 'theme' ? 'bg-primary text-white' : 'border border-border'
            }`}
          >
            Theme Settings
          </button>
          <button
            onClick={() => setActiveTab('staff')}
            disabled={!staffEnabled}
            className={`px-3 py-2 rounded text-xs font-bold uppercase tracking-wider ${
              activeTab === 'staff' ? 'bg-primary text-white' : 'border border-border'
            } ${!staffEnabled ? 'opacity-50 cursor-not-allowed' : ''}`}
            title={staffEnabled ? undefined : 'Modulo kitchen disabilitato'}
          >
            Gestione Staff
          </button>
          <button
            onClick={() => setActiveTab('tables')}
            disabled={!tablesEnabled}
            className={`px-3 py-2 rounded text-xs font-bold uppercase tracking-wider ${
              activeTab === 'tables' ? 'bg-primary text-white' : 'border border-border'
            } ${!tablesEnabled ? 'opacity-50 cursor-not-allowed' : ''}`}
            title={tablesEnabled ? undefined : 'Modulo kitchen disabilitato'}
          >
            Gestione Tavoli
          </button>
          <button
            onClick={() => setActiveTab('printing')}
            disabled={!printingEnabled}
            className={`px-3 py-2 rounded text-xs font-bold uppercase tracking-wider ${
              activeTab === 'printing' ? 'bg-primary text-white' : 'border border-border'
            } ${!printingEnabled ? 'opacity-50 cursor-not-allowed' : ''}`}
            title={printingEnabled ? undefined : 'Modulo printing disabilitato'}
          >
            Configurazioni Stampa
          </button>
          <button
            onClick={() => setActiveTab('menu')}
            disabled={!publicMenuEnabled}
            className={`px-3 py-2 rounded text-xs font-bold uppercase tracking-wider ${
              activeTab === 'menu' ? 'bg-primary text-white' : 'border border-border'
            } ${!publicMenuEnabled ? 'opacity-50 cursor-not-allowed' : ''}`}
            title={publicMenuEnabled ? undefined : 'Modulo public_menu disabilitato'}
          >
            Menu Digitale
          </button>
          <button
            onClick={() => setActiveTab('takeaway')}
            disabled={!publicTakeawayEnabled}
            className={`px-3 py-2 rounded text-xs font-bold uppercase tracking-wider ${
              activeTab === 'takeaway' ? 'bg-primary text-white' : 'border border-border'
            } ${!publicTakeawayEnabled ? 'opacity-50 cursor-not-allowed' : ''}`}
            title={publicTakeawayEnabled ? undefined : 'Modulo public_takeaway disabilitato'}
          >
            Asporto
          </button>
          <button
            onClick={() => setActiveTab('notifications')}
            className={`px-3 py-2 rounded text-xs font-bold uppercase tracking-wider ${
              activeTab === 'notifications' ? 'bg-primary text-white' : 'border border-border'
            }`}
          >
            Notifiche
          </button>
        </div>

        {!staffEnabled && activeTab === 'staff' && (
          <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 font-semibold">
            Modulo kitchen disabilitato: gestione staff non disponibile.
          </div>
        )}

        {!tablesEnabled && activeTab === 'tables' && (
          <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 font-semibold">
            Modulo kitchen disabilitato: gestione tavoli non disponibile.
          </div>
        )}

        {!printingEnabled && activeTab === 'printing' && (
          <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 font-semibold">
            Modulo printing disabilitato: configurazioni e coda stampa non disponibili.
          </div>
        )}

        {!analyticsEnabled && activeTab === 'staff' && (
          <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 font-semibold">
            Modulo analytics disabilitato: sezione rimborsi storico pagamenti non disponibile.
          </div>
        )}

        {displayError && (
          <p className="text-xs text-danger font-medium">{displayError}</p>
        )}

        {activeTab === 'theme' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label htmlFor={fieldId('brandName')} className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Nome Header Globale</label>
                <input
                  id={fieldId('brandName')}
                  value={draft.brandName}
                  onChange={(event) => setDraft((prev) => ({ ...prev, brandName: event.target.value.slice(0, 40) }))}
                  placeholder="Nome brand"
                  className="mt-1 w-full px-3 py-2 rounded border border-border text-sm"
                />
              </div>
              <div className="rounded-lg border border-border p-3" style={{ background: draft.theme.bg, color: draft.theme.textMain }}>
                <p className="text-[10px] uppercase font-bold tracking-widest" style={{ color: draft.theme.textMuted }}>Preview Header</p>
                <div className="mt-2 px-3 py-2 rounded" style={{ background: draft.theme.primary, color: '#ffffff' }}>
                  {draft.brandName || 'OMNIRESTAURANT'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(Object.keys(draft.theme) as Array<keyof UiSettings['theme']>).map((token) => (
                <div key={token} className="rounded-lg border border-border p-3 space-y-2">
                  <label htmlFor={fieldId(`theme-color-${token}`)} className="text-[10px] font-bold uppercase tracking-wider text-text-muted">{token}</label>
                  <div className="flex items-center gap-2">
                    <input
                      id={fieldId(`theme-color-${token}`)}
                      type="color"
                      value={draft.theme[token]}
                      onChange={(event) =>
                        setDraft((prev) => ({
                          ...prev,
                          theme: {
                            ...prev.theme,
                            [token]: event.target.value,
                          },
                        }))
                      }
                      className="h-9 w-14 rounded border border-border bg-white"
                    />
                    <input
                      id={fieldId(`theme-hex-${token}`)}
                      value={draft.theme[token]}
                      onChange={(event) =>
                        setDraft((prev) => ({
                          ...prev,
                          theme: {
                            ...prev.theme,
                            [token]: event.target.value,
                          },
                        }))
                      }
                      className="flex-1 px-3 py-2 rounded border border-border text-xs uppercase"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              {checks.map((entry) => {
                const ok = entry.ratio >= entry.min;
                return (
                  <p key={entry.label} className={`text-xs ${ok ? 'text-success' : 'text-danger'}`}>
                    {entry.label}: {entry.ratio.toFixed(2)} (min {entry.min})
                  </p>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => void save()}
                disabled={saving}
                className="px-4 py-2 rounded bg-primary text-white text-xs font-bold uppercase tracking-wider disabled:opacity-50"
              >
                {saving ? 'Salvataggio...' : 'Salva impostazioni globali'}
              </button>
              <button
                onClick={applyReset}
                className="px-4 py-2 rounded border border-border text-xs font-bold uppercase tracking-wider"
              >
                Ripristina colori di default
              </button>
            </div>
          </div>
        )}

        {activeTab === 'printing' && printingEnabled && (
          <div className="space-y-5">
            {/* ── Sezioni: setup · operazioni · avanzate ─────────────────── */}
            <div className="flex flex-wrap gap-2 border-b border-border pb-3">
              {(
                [
                  { key: 'setup', label: 'Setup', hint: 'Configurazioni · Zone · Collegamenti' },
                  { key: 'ops', label: 'Operazioni', hint: 'Coda di stampa e diagnostica agenti' },
                  { key: 'advanced', label: 'Avanzate', hint: 'Protocollo, logo e footer scontrino' },
                ] as const
              ).map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => setPrintingSection(entry.key)}
                  title={entry.hint}
                  className={`px-3 py-2 rounded text-xs font-bold uppercase tracking-wider ${
                    printingSection === entry.key ? 'bg-primary text-white' : 'border border-border'
                  }`}
                >
                  {entry.label}
                </button>
              ))}
            </div>

            {printingSection === 'setup' && (
              <div className="space-y-6">
                {/* 1 · Configurazioni: fonte unica del routing, in cima */}
                <PrintProfilesPanel
                  focusRequest={routingFocus}
                  onFocusRequestHandled={() => setRoutingFocus(null)}
                />
                {/* 2 · Zone: registry + quali zone stampano */}
                <PrintStationsManager
                  draft={draft}
                  onSetDraft={setDraft}
                  onSavePrinting={requestSavePrinting}
                  savingSettings={saving}
                  printingSuccess={printingSuccess}
                />
                {/* 3 · Collegamenti: agent, stampanti collegate, QZ del browser */}
                <PrintBridgesPanel
                  onOpenConfiguration={(bridge) => setRoutingFocus({ bridgeId: bridge.id })}
                />
              </div>
            )}

            {printingSection === 'ops' && (
              <PrintOpsSection
                printJobs={printJobs}
                printBridges={printBridges}
                onRefreshPrintJobs={onRefreshPrintJobs}
                onDispatchPrintJob={(id) => onDispatchPrintJob(id)}
              />
            )}

            {printingSection === 'advanced' && (
              <PrintSettingsSection
                draft={draft}
                printingSuccess={printingSuccess}
                saving={saving}
                onSetDraft={setDraft}
                onSavePrinting={requestSavePrinting}
              />
            )}
          </div>
        )}

        {activeTab === 'menu' && publicMenuEnabled && (
          <div className="space-y-6">
            <PublicMenuDesignEditor />
          </div>
        )}

        {activeTab === 'takeaway' && publicTakeawayEnabled && (
          <div className="space-y-6">
            <PublicTakeawaySettingsEditor />
          </div>
        )}

        {activeTab === 'notifications' && (
          <div className="space-y-6">
            <NotificationSettingsPanel />
          </div>
        )}

        {activeTab === 'tables' && tablesEnabled && (          <div className="space-y-8">
            <TablesManagementView
              tables={tables}
              loading={loading}
              onCreateTable={onCreateTable}
              onBulkCreateTables={onBulkCreateTables}
              onUpdateTable={onUpdateTable}
              onDeleteTable={onDeleteTable}
            />
          </div>
        )}

        {activeTab === 'staff' && staffEnabled && (
          <div className="space-y-8">
            <StaffView
              staff={staff}
              loading={loading}
              onRefresh={onRefreshStaff}
              onCreate={onCreateStaff}
              onUpdate={onUpdateStaff}
              onResetPin={onResetStaffPin}
              onSetActive={onSetStaffActive}
            />

            {analyticsEnabled && (
              <PaymentsView
                payments={payments}
                onRefresh={(filters?: { kind?: PaymentKind; method?: PaymentMethod; staffId?: string; from?: string; to?: string }) =>
                  onRefreshPayments(filters)
                }
                onRefund={onRefundPayment}
              />
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDisablePrinting}
        title="Disattivare tutte le stampe?"
        message="Con il protocollo su “Disabilitato” non verranno più accodati ticket di produzione, scontrini né preconti. La cucina non riceverà le comande finché non riattivi ESC/POS."
        confirmLabel="Disattiva le stampe"
        onConfirm={() => {
          setConfirmDisablePrinting(false);
          void savePrinting();
        }}
        onCancel={() => setConfirmDisablePrinting(false)}
      />
    </div>
  );
}

