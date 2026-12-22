import { useEffect, useState } from 'react';
import {
  ClipboardList,
  Fuel,
  LayoutDashboard,
  Loader2,
  LogOut,
  Moon,
  Plus,
  Sun,
  Truck,
} from 'lucide-react';
import {
  fetchRefuelings,
  fetchVehicles,
  getSessionUser,
  logoutRequest,
} from './api/client.ts';
import { DashboardView } from './components/DashboardView.tsx';
import { FleetView } from './components/FleetView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { LoginScreen } from './components/LoginScreen.tsx';
import { PhotoInspectionModal } from './components/PhotoInspectionModal.tsx';
import { RegisterWizard } from './components/RegisterWizard.tsx';
import type { PlatformTab, RefuelingRecord, User, Vehicle } from './types.ts';

const NAV_ITEMS: Array<{ id: PlatformTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'painel', label: 'Painel Geral', icon: LayoutDashboard },
  { id: 'registrar', label: 'Registrar', icon: Plus },
  { id: 'abastecimentos', label: 'Abastecimentos', icon: ClipboardList },
  { id: 'frota', label: 'Frota', icon: Truck },
];

export default function App() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('pb_frota_theme');
      if (saved) return saved === 'dark';
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  const [user, setUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState<PlatformTab>('registrar');

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [records, setRecords] = useState<RefuelingRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState('');
  const [inspectingRecord, setInspectingRecord] = useState<RefuelingRecord | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('pb_frota_theme', dark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [dark]);

  useEffect(() => {
    getSessionUser()
      .then((u) => {
        setUser(u);
        if (u?.adm) setActiveTab('painel');
      })
      .finally(() => setAuthChecking(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setDataLoading(true);
    setDataError('');
    Promise.all([fetchVehicles(), fetchRefuelings()])
      .then(([v, r]) => {
        if (cancelled) return;
        setVehicles(v);
        setRecords(r);
      })
      .catch((err) => {
        if (!cancelled) {
          setDataError(err instanceof Error ? err.message : 'Erro ao carregar dados da plataforma.');
        }
      })
      .finally(() => {
        if (!cancelled) setDataLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function handleLogout() {
    await logoutRequest();
    setUser(null);
    setVehicles([]);
    setRecords([]);
  }

  function handleLoginSuccess(loggedUser: User) {
    setUser(loggedUser);
    setActiveTab(loggedUser.adm ? 'painel' : 'registrar');
  }

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center text-slate-600 dark:text-slate-400">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="w-5 h-5 animate-spin text-[#F5B301]" />
          <span>Carregando plataforma...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginScreen
        onLogin={handleLoginSuccess}
        dark={dark}
        onToggleTheme={() => setDark((d) => !d)}
      />
    );
  }

  const pageTitle = NAV_ITEMS.find((i) => i.id === activeTab)?.label ?? 'Plataforma';

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#10324F] dark:bg-[#0A2236] text-white border-r border-slate-800">
        <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#F5B301] text-[#14212E] flex items-center justify-center shrink-0">
            <Fuel className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight truncate">Abastecimento da Frota</p>
            <p className="text-xs text-slate-300 truncate">Pau Brasil Distribuidora</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Navegação principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#F5B301] text-[#14212E]'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">{user.nome}</p>
            <p className="text-xs text-slate-300">{user.adm ? 'Administrador' : 'Operador de Pista'}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/20 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 lg:pb-0">
        {/* Top Bar */}
        <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="lg:hidden w-8 h-8 rounded-lg bg-[#F5B301] text-[#14212E] flex items-center justify-center shrink-0">
              <Fuel className="w-4 h-4" />
            </span>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeTab !== 'registrar' && (
              <button
                type="button"
                onClick={() => setActiveTab('registrar')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F5B301] hover:bg-[#E0A300] text-[#14212E] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo abastecimento</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label={dark ? 'Ativar modo claro' : 'Ativar modo escuro'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sair"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {dataError && (
            <div role="alert" className="mb-5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm font-medium text-red-800 dark:text-red-300">
              {dataError}
            </div>
          )}

          {dataLoading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((k) => (
                  <div key={k} className="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
                ))}
              </div>
              <div className="h-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'painel' && (
                <DashboardView
                  user={user}
                  records={records}
                  vehicles={vehicles}
                  onNavigate={setActiveTab}
                  onInspectRecord={setInspectingRecord}
                />
              )}

              {activeTab === 'registrar' && (
                <RegisterWizard
                  vehicles={vehicles}
                  records={records}
                  onSaved={(saved) => {
                    setRecords((prev) => [saved, ...prev]);
                  }}
                />
              )}

              {activeTab === 'abastecimentos' && (
                <HistoryView
                  user={user}
                  records={records}
                  vehicles={vehicles}
                  onInspectRecord={setInspectingRecord}
                  onDeleted={(id) => {
                    setRecords((prev) => prev.filter((r) => r.id !== id));
                  }}
                  onNavigateRegister={() => setActiveTab('registrar')}
                />
              )}

              {activeTab === 'frota' && (
                <FleetView
                  user={user}
                  vehicles={vehicles}
                  records={records}
                  onVehicleAdded={(v) => {
                    setVehicles((prev) => [...prev, v].sort((a, b) => a.placa.localeCompare(b.placa)));
                  }}
                  onVehicleUpdated={(updated) => {
                    setVehicles((prev) => prev.map((v) => (v.placa === updated.placa ? updated : v)));
                  }}
                  onInspectRecord={setInspectingRecord}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegação móvel"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 h-16"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'text-[#10324F] dark:text-[#F5B301]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Photo Inspection Modal */}
      <PhotoInspectionModal
        record={inspectingRecord}
        user={user}
        onClose={() => setInspectingRecord(null)}
        onUpdated={(updated) => {
          setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
          setInspectingRecord(updated);
        }}
      />
    </div>
  );
}
