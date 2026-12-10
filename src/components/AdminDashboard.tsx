"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  Ban,
  CalendarPlus,
  Check,
  CheckCheck,
  Clock,
  CreditCard,
  DollarSign,
  Eye,
  MessageCircle,
  QrCode,
  RefreshCw,
  Search,
  Store,
  X,
} from "lucide-react";
import {
  PAYMENT_METHODS,
  PROFESSIONALS,
  SERVICES,
  TIME_SLOTS,
  formatBRL,
  type BookingRecord,
  type BookingStatus,
  type PaymentMethodId,
  type PaymentStatus,
} from "@/data/studio";
import { StudioLogo } from "@/components/StudioLogo";
import { RoleSwitcherBar } from "@/components/RoleSwitcherBar";
import { OVERLAY_TRANSITION } from "@/lib/motion";
import { notifyBookingsChanged, subscribeToBookingsSync } from "@/lib/sync";

interface UpcomingDateOption {
  iso: string;
  weekdayShort: string;
  dayMonth: string;
  isToday: boolean;
}

const ADMIN_FILTER_EVENT = "monteiro:admin-filter";
const ALLOWED_STATUS_FILTERS = new Set([
  "all",
  "pending",
  "confirmed",
  "completed",
  "cancelled",
]);

function subscribeToAdminUrl(cb: () => void) {
  window.addEventListener("popstate", cb);
  window.addEventListener(ADMIN_FILTER_EVENT, cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener(ADMIN_FILTER_EVENT, cb);
  };
}

function getAdminUrlSnapshot(): string {
  return window.location.search;
}

function getAdminServerSnapshot(): string {
  return "";
}

const STATUS_BADGE: Record<
  BookingStatus,
  { label: string; classes: string }
> = {
  pending: {
    label: "Pendente",
    classes:
      "bg-[var(--bk-amber-soft)] text-[var(--bk-amber)] border-[var(--bk-amber)]/35",
  },
  confirmed: {
    label: "Confirmado",
    classes:
      "bg-[var(--bk-emerald-soft)] text-[var(--bk-emerald)] border-[var(--bk-emerald)]/30",
  },
  completed: {
    label: "Concluído",
    classes: "bg-[#E5E7EB] text-[#1F2937] border-[#9CA3AF]/40",
  },
  cancelled: {
    label: "Cancelado",
    classes:
      "bg-[var(--bk-danger-soft)] text-[var(--bk-danger)] border-[var(--bk-danger)]/30",
  },
};

const PAYMENT_STATUS_BADGE: Record<
  PaymentStatus,
  { label: string; classes: string }
> = {
  awaiting_pix: {
    label: "Aguardando Pix",
    classes: "bg-[var(--bk-amber-soft)] text-[var(--bk-amber)]",
  },
  paid: {
    label: "Pago",
    classes: "bg-[var(--bk-emerald-soft)] text-[var(--bk-emerald)]",
  },
  pay_on_site: {
    label: "Cobrar no local",
    classes: "bg-[#F3F4F6] text-[#374151]",
  },
  refunded: {
    label: "Estornado",
    classes: "bg-[var(--bk-danger-soft)] text-[var(--bk-danger)]",
  },
};

export function AdminDashboard() {
  const shouldReduceMotion = useReducedMotion();

  const searchString = useSyncExternalStore(
    subscribeToAdminUrl,
    getAdminUrlSnapshot,
    getAdminServerSnapshot
  );

  const params = new URLSearchParams(searchString);
  const rawStatus = params.get("status") ?? "all";
  const statusFilter = (
    ALLOWED_STATUS_FILTERS.has(rawStatus) ? rawStatus : "all"
  ) as "all" | BookingStatus;
  const proFilter = params.get("profissional") ?? "all";
  const searchQuery = params.get("busca") ?? "";

  const setUrlParam = (key: string, value: string | null) => {
    const url = new URL(window.location.href);
    if (!value || value === "all") {
      url.searchParams.delete(key);
    } else {
      url.searchParams.set(key, value);
    }
    window.history.replaceState({}, "", url.toString());
    window.dispatchEvent(new Event(ADMIN_FILTER_EVENT));
  };

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [upcomingDates, setUpcomingDates] = useState<UpcomingDateOption[]>([]);
  const [stats, setStats] = useState({
    totalCount: 0,
    pendingCount: 0,
    confirmedCount: 0,
    completedCount: 0,
    activeRevenue: 0,
    paidRevenue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState("");
  const [noteSavedFeedback, setNoteSavedFeedback] = useState(false);

  // Inspector Drawer state
  const [inspectedBooking, setInspectedBooking] =
    useState<BookingRecord | null>(null);
  const [adminNoteDraft, setAdminNoteDraft] = useState("");
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const drawerPrevFocusRef = useRef<HTMLElement | null>(null);

  // New manual walk-in modal state
  const [walkInOpen, setWalkInOpen] = useState(false);
  const walkInCloseRef = useRef<HTMLButtonElement>(null);
  const [walkInName, setWalkInName] = useState("");
  const [walkInPhone, setWalkInPhone] = useState("");
  const [walkInServiceId, setWalkInServiceId] = useState(SERVICES[0].id);
  const [walkInProId, setWalkInProId] = useState(PROFESSIONALS[0].id);
  const [walkInDate, setWalkInDate] = useState("");
  const [walkInTime, setWalkInTime] = useState("17:30");
  const [walkInPayment, setWalkInPayment] =
    useState<PaymentMethodId>("in_person");
  const [walkInError, setWalkInError] = useState<string | null>(null);
  const [walkInSaving, setWalkInSaving] = useState(false);

  const fetchAll = useCallback(() => {
    return fetch("/api/bookings", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          setFetchError("Não foi possível atualizar a fila de solicitações.");
          return;
        }
        const payload = (await res.json()) as {
          bookings: BookingRecord[];
          stats: typeof stats;
          upcomingDates: UpcomingDateOption[];
        };
        setFetchError(null);
        setBookings(payload.bookings);
        setStats(payload.stats);
        setUpcomingDates(payload.upcomingDates);
        setWalkInDate((curr) => curr || payload.upcomingDates[0]?.iso || "");
      })
      .catch(() => {
        setFetchError("Falha de rede ao consultar o servidor de agendamentos.");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchAll();
    const unsub = subscribeToBookingsSync(() => {
      fetchAll();
    });
    const poll = window.setInterval(() => {
      fetchAll();
    }, 5000);

    return () => {
      unsub();
      window.clearInterval(poll);
    };
  }, [fetchAll]);

  // Key drawer open/close lifecycle strictly on boolean open state so saving note doesn't hijack focus!
  const isInspectorOpen = inspectedBooking !== null;
  useEffect(() => {
    if (!isInspectorOpen) return;
    drawerPrevFocusRef.current = document.activeElement as HTMLElement | null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInspectedBooking(null);
    };
    window.addEventListener("keydown", onKeyDown);
    drawerCloseRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      drawerPrevFocusRef.current?.focus?.();
    };
  }, [isInspectorOpen]);

  useEffect(() => {
    if (!walkInOpen) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setWalkInOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    walkInCloseRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      prevFocus?.focus?.();
    };
  }, [walkInOpen]);

  const walkInOccupiedSlots = useMemo(() => {
    const taken = new Set<string>();
    const targetDate = walkInDate || upcomingDates[0]?.iso || "";
    for (const b of bookings) {
      if (
        b.status !== "cancelled" &&
        b.professionalId === walkInProId &&
        b.date === targetDate
      ) {
        taken.add(b.time);
      }
    }
    return taken;
  }, [bookings, walkInProId, walkInDate, upcomingDates]);

  const effectiveWalkInTime = walkInOccupiedSlots.has(walkInTime)
    ? TIME_SLOTS.find((t) => !walkInOccupiedSlots.has(t)) ?? ""
    : walkInTime;

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (proFilter !== "all" && b.professionalId !== proFilter) return false;
      if (q) {
        const hay =
          `${b.protocol} ${b.clientName} ${b.clientPhone} ${b.serviceName} ${b.paymentMethodLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, statusFilter, proFilter, searchQuery]);

  const handlePatchBooking = async (
    id: string,
    patch: {
      status?: BookingStatus;
      paymentStatus?: PaymentStatus;
      adminNote?: string;
    },
    announcement: string
  ) => {
    setBusyId(id);
    setActionError(null);
    try {
      const res = await fetch(`/api/bookings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const payload = (await res.json()) as {
        booking?: BookingRecord;
        error?: string;
      };
      if (!res.ok || !payload.booking) {
        const msg = payload.error ?? "Não foi possível atualizar a solicitação.";
        setActionError(msg);
        setStatusFeedback(msg);
        return;
      }
      setStatusFeedback(announcement);
      if (patch.adminNote !== undefined) {
        setNoteSavedFeedback(true);
        window.setTimeout(() => setNoteSavedFeedback(false), 1800);
      }
      if (inspectedBooking?.id === id) {
        setInspectedBooking(payload.booking);
      }
      notifyBookingsChanged();
      await fetchAll();
    } catch {
      const msg = "Falha de conexão ao salvar alteração.";
      setActionError(msg);
      setStatusFeedback(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateWalkIn = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setWalkInError(null);
    const digits = walkInPhone.replace(/\D/g, "");
    if (!walkInName.trim() || digits.length < 10) {
      setWalkInError("Informe o nome e um WhatsApp válido com DDD.");
      return;
    }
    if (!effectiveWalkInTime) {
      setWalkInError("Sem horários livres nesta data para o profissional.");
      return;
    }

    setWalkInSaving(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName: walkInName,
          clientPhone: walkInPhone,
          serviceId: walkInServiceId,
          professionalId: walkInProId,
          date: walkInDate || upcomingDates[0]?.iso,
          time: effectiveWalkInTime,
          paymentMethod: walkInPayment,
          createdByAdmin: true,
        }),
      });
      const payload = (await res.json()) as {
        booking?: BookingRecord;
        error?: string;
      };
      if (!res.ok || !payload.booking) {
        setWalkInError(payload.error ?? "Erro ao criar encaixe.");
        return;
      }
      setWalkInOpen(false);
      setWalkInName("");
      setWalkInPhone("");
      setStatusFeedback(
        `Encaixe ${payload.booking.protocol} criado e confirmado.`
      );
      notifyBookingsChanged();
      await fetchAll();
    } catch {
      setWalkInError("Falha de conexão ao salvar encaixe.");
    } finally {
      setWalkInSaving(false);
    }
  };

  const formatDatePt = (iso: string) => {
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}`;
  };

  const buildClientWhatsAppLink = (b: BookingRecord): string | null => {
    const digits = b.clientPhone.replace(/\D/g, "");
    if (digits.length < 10) return null;
    const targetPhone = digits.startsWith("55") ? digits : `55${digits}`;

    const statusMsg =
      b.status === "confirmed"
        ? "está *CONFIRMADO*"
        : b.status === "cancelled"
        ? "foi *cancelado*"
        : b.status === "completed"
        ? "foi *concluído*. Obrigado pela preferência"
        : "foi recebido pela nossa recepção";

    const msg = [
      `Olá, *${b.clientName}*! Aqui é da recepção do Monteiro Grooming.`,
      `Seu agendamento *${b.protocol}* (${b.serviceName} com ${b.professionalName}) para *${formatDatePt(b.date)} às ${b.time}* ${statusMsg}.`,
      `Forma de pagamento registrada: ${b.paymentMethodLabel} (${formatBRL(b.finalPrice)}).`,
    ].join("\n\n");

    return `https://wa.me/${targetPhone}?text=${encodeURIComponent(msg)}`;
  };

  const getWhatsAppCtaLabel = (status: BookingStatus) => {
    if (status === "confirmed") return "Enviar confirmação no WhatsApp do cliente";
    if (status === "cancelled") return "Enviar aviso de cancelamento no WhatsApp";
    if (status === "completed") return "Enviar agradecimento pós-atendimento";
    return "Contatar cliente no WhatsApp";
  };

  const PaymentIcon = ({ method }: { method: PaymentMethodId }) => {
    if (method === "pix") {
      return (
        <QrCode
          className="h-3.5 w-3.5 text-[var(--bk-emerald)]"
          aria-hidden="true"
        />
      );
    }
    if (method === "credit_card") {
      return (
        <CreditCard className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
      );
    }
    return <Store className="h-3.5 w-3.5 text-[#6B7280]" aria-hidden="true" />;
  };

  const hasActiveFilters =
    statusFilter !== "all" || proFilter !== "all" || searchQuery.trim() !== "";

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bk-admin-bg)] text-[#111827]">
      <RoleSwitcherBar currentRole="admin" pendingCount={stats.pendingCount} />

      <header className="bg-[var(--bk-dark-2)] text-white border-b border-white/10">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <StudioLogo variant="on-dark" className="h-9 w-9 shrink-0" />
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">
                Central de Agendamentos & Pagamentos
              </h1>
              <p className="text-xs text-white/65">
                Recepção Monteiro • Sincronização automática de solicitações
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void fetchAll()}
              aria-label="Atualizar lista de solicitações"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-[var(--bk-radius)] border border-white/20 bg-white/5 hover:bg-white/15 text-xs font-medium text-white cursor-pointer transition-colors duration-150"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Atualizar</span>
            </button>

            <button
              type="button"
              data-testid="open-walkin-modal"
              onClick={() => setWalkInOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-[var(--bk-radius)] bg-[var(--bk-emerald)] hover:bg-[var(--bk-emerald-hover)] text-xs font-semibold text-white cursor-pointer transition-colors duration-150"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>Novo Encaixe Manual</span>
            </button>
          </div>
        </div>
      </header>

      <main
        id="conteudo-principal"
        className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6"
      >
        {(fetchError || actionError) && (
          <div
            role="alert"
            className="p-4 rounded-[var(--bk-radius)] bg-[var(--bk-danger-soft)] border border-[var(--bk-danger)]/30 flex items-center justify-between gap-3 text-xs sm:text-sm text-[var(--bk-danger)] font-medium"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{fetchError ?? actionError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                void fetchAll();
              }}
              className="min-h-[34px] px-3 rounded-[4px] bg-[var(--bk-danger)] text-white text-xs font-semibold cursor-pointer"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {/* 4 KPI Cards */}
        <section
          aria-label="Indicadores operacionais"
          className="grid grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <button
            type="button"
            aria-pressed={statusFilter === "pending"}
            onClick={() =>
              setUrlParam(
                "status",
                statusFilter === "pending" ? "all" : "pending"
              )
            }
            className={`text-left bg-white border rounded-[var(--bk-radius)] p-4 sm:p-5 cursor-pointer transition-colors duration-150 ${
              statusFilter === "pending"
                ? "border-[var(--bk-amber)] ring-1 ring-[var(--bk-amber)]"
                : "border-[var(--bk-admin-rule)] hover:border-[var(--bk-amber)]"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Solicitações Pendentes</span>
              <Clock
                className="h-4 w-4 text-[var(--bk-amber)]"
                aria-hidden="true"
              />
            </div>
            <p
              data-testid="kpi-pending-count"
              className="bk-mono text-2xl sm:text-3xl font-bold text-[#111827] mt-2"
            >
              {stats.pendingCount}
            </p>
            <p className="text-[11px] text-[var(--bk-amber)] font-medium mt-1">
              Aguardando aprovação da recepção
            </p>
          </button>

          <button
            type="button"
            aria-pressed={statusFilter === "confirmed"}
            onClick={() =>
              setUrlParam(
                "status",
                statusFilter === "confirmed" ? "all" : "confirmed"
              )
            }
            className={`text-left bg-white border rounded-[var(--bk-radius)] p-4 sm:p-5 cursor-pointer transition-colors duration-150 ${
              statusFilter === "confirmed"
                ? "border-[var(--bk-emerald)] ring-1 ring-[var(--bk-emerald)]"
                : "border-[var(--bk-admin-rule)] hover:border-[var(--bk-emerald)]"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Horários Confirmados</span>
              <CheckCheck
                className="h-4 w-4 text-[var(--bk-emerald)]"
                aria-hidden="true"
              />
            </div>
            <p className="bk-mono text-2xl sm:text-3xl font-bold text-[#111827] mt-2">
              {stats.confirmedCount}
            </p>
            <p className="text-[11px] text-[var(--bk-emerald)] font-medium mt-1">
              Prontos para atendimento
            </p>
          </button>

          <div className="bg-white border border-[var(--bk-admin-rule)] rounded-[var(--bk-radius)] p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Receita Total na Agenda</span>
              <DollarSign
                className="h-4 w-4 text-[#4B5563]"
                aria-hidden="true"
              />
            </div>
            <p className="bk-mono text-2xl sm:text-3xl font-bold text-[#111827] mt-2">
              {formatBRL(stats.activeRevenue)}
            </p>
            <p className="text-[11px] text-[#6B7280] mt-1">
              Soma de reservas ativas
            </p>
          </div>

          <div className="bg-white border border-[var(--bk-admin-rule)] rounded-[var(--bk-radius)] p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Pagamentos Liquidados</span>
              <QrCode
                className="h-4 w-4 text-[var(--bk-emerald)]"
                aria-hidden="true"
              />
            </div>
            <p className="bk-mono text-2xl sm:text-3xl font-bold text-[var(--bk-emerald)] mt-2">
              {formatBRL(stats.paidRevenue)}
            </p>
            <p className="text-[11px] text-[#6B7280] mt-1">
              Pix confirmados e cartões
            </p>
          </div>
        </section>

        {/* Filter & Search Toolbar */}
        <section
          aria-label="Filtros de solicitações"
          className="bg-white border border-[var(--bk-admin-rule)] rounded-[var(--bk-radius)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div
            role="group"
            aria-label="Filtrar por status"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0"
          >
            {(
              [
                { id: "all", label: "Todas" },
                { id: "pending", label: `Pendentes (${stats.pendingCount})` },
                { id: "confirmed", label: "Confirmadas" },
                { id: "completed", label: "Concluídas" },
                { id: "cancelled", label: "Canceladas" },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`admin-filter-${tab.id}`}
                  aria-pressed={active}
                  onClick={() => setUrlParam("status", tab.id)}
                  className={`min-h-[36px] px-3.5 rounded-[4px] text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                    active
                      ? "bg-[#111827] text-white"
                      : "bg-[#F3F4F6] text-[#4B5563] hover:bg-[#E5E7EB]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div>
              <label htmlFor="admin-pro-filter" className="sr-only">
                Filtrar por profissional
              </label>
              <select
                id="admin-pro-filter"
                value={proFilter}
                onChange={(e) => setUrlParam("profissional", e.target.value)}
                className="w-full sm:w-auto min-h-[38px] px-3 rounded-[4px] border border-[var(--bk-admin-rule)] bg-white text-xs text-[#111827] cursor-pointer"
              >
                <option value="all">Todos os especialistas</option>
                {PROFESSIONALS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative flex-1 sm:w-60">
              <label htmlFor="admin-search" className="sr-only">
                Buscar por nome, protocolo, telefone ou pagamento
              </label>
              <Search
                className="h-4 w-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="admin-search"
                data-testid="admin-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setUrlParam("busca", e.target.value)}
                placeholder="Nome, protocolo, Pix..."
                className="w-full min-h-[38px] pl-9 pr-3 rounded-[4px] border border-[var(--bk-admin-rule)] bg-[#F9FAFB] focus:bg-white text-xs text-[#111827]"
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setUrlParam("status", "all");
                  setUrlParam("profissional", "all");
                  setUrlParam("busca", null);
                }}
                className="min-h-[38px] px-3 rounded-[4px] text-xs font-semibold text-[var(--bk-danger)] hover:bg-[var(--bk-danger-soft)] cursor-pointer"
              >
                Limpar
              </button>
            )}
          </div>
        </section>

        {/* Requests Data Table */}
        <section
          aria-label="Fila de solicitações de agendamento"
          className="bg-white border border-[var(--bk-admin-rule)] rounded-[var(--bk-radius)] overflow-hidden"
        >
          {loading ? (
            <div className="p-12 text-center text-sm text-[#6B7280]">
              Carregando fila de solicitações...
            </div>
          ) : filteredBookings.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-base font-semibold text-[#111827]">
                Nenhuma solicitação encontrada para este filtro.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setUrlParam("status", "all");
                    setUrlParam("profissional", "all");
                    setUrlParam("busca", null);
                  }}
                  className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-[4px] bg-[#111827] text-white text-xs font-semibold cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--bk-admin-rule)] bg-[#F9FAFB] text-[11px] font-semibold text-[#4B5563]">
                    <th scope="col" className="py-3.5 px-4">
                      Protocolo & Horário
                    </th>
                    <th scope="col" className="py-3.5 px-4">
                      Cliente
                    </th>
                    <th scope="col" className="py-3.5 px-4">
                      Serviço & Especialista
                    </th>
                    <th scope="col" className="py-3.5 px-4">
                      Forma de Pagamento
                    </th>
                    <th scope="col" className="py-3.5 px-4">
                      Status
                    </th>
                    <th scope="col" className="py-3.5 px-4 text-right">
                      Ações Rápidas
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bk-admin-rule)] text-sm">
                  {filteredBookings.map((item) => {
                    const st = STATUS_BADGE[item.status];
                    const payBadge = PAYMENT_STATUS_BADGE[item.paymentStatus];
                    const isBusy = busyId === item.id;

                    return (
                      <tr
                        key={item.id}
                        data-testid={`admin-row-${item.protocol}`}
                        className={`transition-colors duration-150 ${
                          item.status === "pending"
                            ? "bg-[#FFFBEB]/45 hover:bg-[#FFFBEB]"
                            : "hover:bg-[#F9FAFB]"
                        }`}
                      >
                        <th
                          scope="row"
                          className="py-4 px-4 align-top whitespace-nowrap font-normal"
                        >
                          <p className="bk-mono text-xs font-bold text-[#111827]">
                            {item.protocol}
                          </p>
                          <p className="bk-mono text-xs text-[#4B5563] mt-0.5">
                            {formatDatePt(item.date)} às{" "}
                            <strong className="text-[#111827]">
                              {item.time}
                            </strong>
                          </p>
                        </th>

                        <td className="py-4 px-4 align-top">
                          <p className="font-semibold text-[#111827]">
                            {item.clientName}
                          </p>
                          <p className="bk-mono text-xs text-[#6B7280] mt-0.5">
                            {item.clientPhone}
                          </p>
                          {item.clientNotes && (
                            <p className="text-xs text-[var(--bk-amber)] mt-1 max-w-[24ch] truncate">
                              “{item.clientNotes}”
                            </p>
                          )}
                        </td>

                        <td className="py-4 px-4 align-top">
                          <p className="font-medium text-[#111827]">
                            {item.serviceName}
                          </p>
                          <p className="text-xs text-[#6B7280] mt-0.5">
                            {item.professionalName} • {item.durationMinutes} min
                          </p>
                        </td>

                        <td className="py-4 px-4 align-top whitespace-nowrap">
                          <div className="flex items-center gap-1.5 font-medium text-xs text-[#111827]">
                            <PaymentIcon method={item.paymentMethod} />
                            <span>{item.paymentMethodLabel}</span>
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="bk-mono text-sm font-bold text-[#111827]">
                              {formatBRL(item.finalPrice)}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-[4px] ${payBadge.classes}`}
                            >
                              {payBadge.label}
                            </span>
                          </div>
                        </td>

                        <td className="py-4 px-4 align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-[4px] border text-xs font-semibold ${st.classes}`}
                          >
                            {st.label}
                          </span>
                        </td>

                        <td className="py-4 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {item.status === "pending" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                data-testid={`approve-btn-${item.protocol}`}
                                aria-label={`Aprovar agendamento de ${item.clientName} (${item.protocol})`}
                                onClick={() =>
                                  void handlePatchBooking(
                                    item.id,
                                    { status: "confirmed" },
                                    `Agendamento ${item.protocol} aprovado.`
                                  )
                                }
                                className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-[4px] bg-[var(--bk-emerald)] hover:bg-[var(--bk-emerald-hover)] text-white text-xs font-semibold cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Aprovar</span>
                              </button>
                            )}

                            {item.paymentStatus !== "paid" &&
                              item.status !== "cancelled" && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  data-testid={`mark-paid-btn-${item.protocol}`}
                                  aria-label={`Marcar pagamento de ${item.clientName} (${item.protocol}) como pago`}
                                  onClick={() =>
                                    void handlePatchBooking(
                                      item.id,
                                      { paymentStatus: "paid" },
                                      `Pagamento de ${item.protocol} confirmado.`
                                    )
                                  }
                                  className="inline-flex items-center min-h-[34px] px-2.5 rounded-[4px] border border-[var(--bk-emerald)]/40 bg-[var(--bk-emerald-soft)] hover:bg-[var(--bk-emerald)] text-[var(--bk-emerald)] hover:text-white text-xs font-semibold cursor-pointer transition-colors duration-150"
                                >
                                  Marcar Pago
                                </button>
                              )}

                            {item.status === "confirmed" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                data-testid={`complete-btn-${item.protocol}`}
                                aria-label={`Concluir atendimento de ${item.clientName} (${item.protocol})`}
                                onClick={() =>
                                  void handlePatchBooking(
                                    item.id,
                                    {
                                      status: "completed",
                                      paymentStatus: "paid",
                                    },
                                    `Atendimento ${item.protocol} concluído.`
                                  )
                                }
                                className="inline-flex items-center min-h-[34px] px-2.5 rounded-[4px] bg-[#111827] hover:bg-[#374151] text-white text-xs font-semibold cursor-pointer"
                              >
                                Concluir
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setInspectedBooking(item);
                                setAdminNoteDraft(item.adminNote ?? "");
                              }}
                              aria-label={`Abrir detalhes de ${item.clientName} (${item.protocol})`}
                              className="inline-flex items-center justify-center w-[34px] h-[34px] rounded-[4px] border border-[var(--bk-admin-rule)] bg-white hover:bg-[#F3F4F6] text-[#374151] cursor-pointer"
                            >
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            </button>

                            {item.status !== "cancelled" &&
                              item.status !== "completed" && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handlePatchBooking(
                                      item.id,
                                      { status: "cancelled" },
                                      `Agendamento ${item.protocol} cancelado.`
                                    )
                                  }
                                  aria-label={`Cancelar solicitação de ${item.clientName} (${item.protocol})`}
                                  title="Cancelar e liberar horário"
                                  className="inline-flex items-center justify-center w-[34px] h-[34px] rounded-[4px] border border-[var(--bk-admin-rule)] bg-white hover:bg-[var(--bk-danger-soft)] text-[#6B7280] hover:text-[var(--bk-danger)] cursor-pointer"
                                >
                                  <Ban className="h-4 w-4" aria-hidden="true" />
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="sr-only" aria-live="polite">
          {statusFeedback}
        </div>
      </main>

      {/* Slide-Over Request Detail Drawer */}
      <AnimatePresence>
        {inspectedBooking && (
          <div
            className="fixed inset-0 z-50 flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inspector-drawer-title"
          >
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={OVERLAY_TRANSITION}
              onClick={() => setInspectedBooking(null)}
              className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
              aria-hidden="true"
            />

            <motion.div
              initial={shouldReduceMotion ? false : { x: "100%" }}
              animate={{ x: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { x: "100%" }}
              transition={OVERLAY_TRANSITION}
              className="relative z-10 w-full max-w-[490px] h-full bg-white border-l border-[var(--bk-admin-rule)] overflow-y-auto p-6 sm:p-7 flex flex-col justify-between gap-6"
            >
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--bk-admin-rule)]">
                  <div>
                    <p className="bk-mono text-xs font-bold text-[#6B7280]">
                      Ficha da Solicitação • {inspectedBooking.protocol}
                    </p>
                    <h2
                      id="inspector-drawer-title"
                      className="text-xl font-bold text-[#111827] mt-0.5"
                    >
                      {inspectedBooking.clientName}
                    </h2>
                  </div>
                  <button
                    ref={drawerCloseRef}
                    type="button"
                    onClick={() => setInspectedBooking(null)}
                    aria-label="Fechar detalhes da solicitação"
                    className="w-9 h-9 rounded-[4px] border border-[var(--bk-admin-rule)] inline-flex items-center justify-center text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Live Status & Payment Status Badges */}
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-[4px] border text-xs font-semibold ${
                      STATUS_BADGE[inspectedBooking.status].classes
                    }`}
                  >
                    Status: {STATUS_BADGE[inspectedBooking.status].label}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-[4px] text-xs font-semibold ${
                      PAYMENT_STATUS_BADGE[inspectedBooking.paymentStatus]
                        .classes
                    }`}
                  >
                    Pagamento:{" "}
                    {PAYMENT_STATUS_BADGE[inspectedBooking.paymentStatus].label}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-4 text-sm bg-[#F9FAFB] p-4 rounded-[var(--bk-radius)] border border-[var(--bk-admin-rule)]">
                  <div>
                    <dt className="text-xs text-[#6B7280]">WhatsApp</dt>
                    <dd className="bk-mono font-semibold text-[#111827] mt-0.5">
                      {inspectedBooking.clientPhone}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B7280]">Data e Hora</dt>
                    <dd className="bk-mono font-semibold text-[#111827] mt-0.5">
                      {formatDatePt(inspectedBooking.date)} às{" "}
                      {inspectedBooking.time}
                    </dd>
                  </div>
                  {inspectedBooking.clientEmail && (
                    <div className="col-span-2">
                      <dt className="text-xs text-[#6B7280]">E-mail</dt>
                      <dd className="font-medium text-[#111827] mt-0.5">
                        {inspectedBooking.clientEmail}
                      </dd>
                    </div>
                  )}
                  <div className="col-span-2">
                    <dt className="text-xs text-[#6B7280]">
                      Serviço & Especialista
                    </dt>
                    <dd className="font-semibold text-[#111827] mt-0.5">
                      {inspectedBooking.serviceName} •{" "}
                      {inspectedBooking.professionalName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B7280]">
                      Forma de Pagamento
                    </dt>
                    <dd className="font-semibold text-[#111827] mt-0.5">
                      {inspectedBooking.paymentMethodLabel}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6B7280]">Valor Final</dt>
                    <dd className="bk-mono font-bold text-[var(--bk-emerald)] mt-0.5">
                      {formatBRL(inspectedBooking.finalPrice)}
                    </dd>
                  </div>
                </dl>

                {/* Quick Status Actions inside Drawer */}
                <div className="flex flex-wrap items-center gap-2">
                  {inspectedBooking.status === "pending" && (
                    <button
                      type="button"
                      disabled={busyId === inspectedBooking.id}
                      onClick={() =>
                        void handlePatchBooking(
                          inspectedBooking.id,
                          { status: "confirmed" },
                          `Agendamento ${inspectedBooking.protocol} aprovado.`
                        )
                      }
                      className="min-h-[36px] px-3.5 rounded-[4px] bg-[var(--bk-emerald)] text-white text-xs font-semibold cursor-pointer"
                    >
                      Aprovar solicitação
                    </button>
                  )}

                  {inspectedBooking.paymentStatus !== "paid" &&
                    inspectedBooking.status !== "cancelled" && (
                      <button
                        type="button"
                        disabled={busyId === inspectedBooking.id}
                        onClick={() =>
                          void handlePatchBooking(
                            inspectedBooking.id,
                            { paymentStatus: "paid" },
                            `Pagamento de ${inspectedBooking.protocol} confirmado.`
                          )
                        }
                        className="min-h-[36px] px-3.5 rounded-[4px] border border-[var(--bk-emerald)] text-[var(--bk-emerald)] text-xs font-semibold cursor-pointer"
                      >
                        Confirmar pagamento
                      </button>
                    )}

                  {inspectedBooking.status !== "cancelled" &&
                    inspectedBooking.status !== "completed" && (
                      <button
                        type="button"
                        disabled={busyId === inspectedBooking.id}
                        onClick={() =>
                          void handlePatchBooking(
                            inspectedBooking.id,
                            { status: "cancelled" },
                            `Agendamento ${inspectedBooking.protocol} cancelado.`
                          )
                        }
                        className="min-h-[36px] px-3.5 rounded-[4px] border border-[var(--bk-danger)]/40 text-[var(--bk-danger)] text-xs font-semibold cursor-pointer"
                      >
                        Cancelar reserva
                      </button>
                    )}
                </div>

                {inspectedBooking.clientNotes && (
                  <div className="p-3.5 rounded-[var(--bk-radius)] bg-[#FFFBEB] border border-[var(--bk-amber)]/30 text-xs space-y-1">
                    <p className="font-semibold text-[var(--bk-amber)]">
                      Observação enviada pelo cliente:
                    </p>
                    <p className="text-[#111827]">
                      {inspectedBooking.clientNotes}
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <label
                    htmlFor="admin-internal-note"
                    className="block text-xs font-semibold text-[#111827]"
                  >
                    Anotação interna da recepção
                  </label>
                  <textarea
                    id="admin-internal-note"
                    rows={3}
                    value={adminNoteDraft}
                    onChange={(e) => setAdminNoteDraft(e.target.value)}
                    placeholder="Ex.: Comprovante Pix conferido; cliente pediu café expresso."
                    className="w-full p-3 rounded-[4px] border border-[var(--bk-admin-rule)] text-xs text-[#111827]"
                  />
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={busyId === inspectedBooking.id}
                      onClick={() =>
                        void handlePatchBooking(
                          inspectedBooking.id,
                          { adminNote: adminNoteDraft },
                          "Nota interna salva."
                        )
                      }
                      className="min-h-[36px] px-4 rounded-[4px] bg-[#111827] text-white text-xs font-semibold cursor-pointer"
                    >
                      {busyId === inspectedBooking.id
                        ? "Salvando..."
                        : "Salvar anotação"}
                    </button>
                    {noteSavedFeedback && (
                      <span className="text-xs font-semibold text-[var(--bk-emerald)]">
                        Anotação salva!
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--bk-admin-rule)] space-y-2.5">
                {(() => {
                  const waLink = buildClientWhatsAppLink(inspectedBooking);
                  if (!waLink) {
                    return (
                      <p className="text-xs text-[var(--bk-danger)] text-center">
                        Telefone do cliente sem DDD válido para WhatsApp.
                      </p>
                    );
                  }
                  return (
                    <a
                      href={waLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[var(--bk-radius)] bg-[var(--bk-emerald)] hover:bg-[var(--bk-emerald-hover)] text-white text-xs font-semibold transition-colors duration-150"
                    >
                      <MessageCircle
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{getWhatsAppCtaLabel(inspectedBooking.status)}</span>
                    </a>
                  );
                })()}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Manual Walk-In Booking Modal */}
      <AnimatePresence>
        {walkInOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="walkin-modal-title"
          >
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={OVERLAY_TRANSITION}
              onClick={() => setWalkInOpen(false)}
              className="fixed inset-0 bg-black/50"
              aria-hidden="true"
            />

            <motion.div
              initial={
                shouldReduceMotion ? false : { opacity: 0, scale: 0.96 }
              }
              animate={{ opacity: 1, scale: 1 }}
              exit={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.97 }
              }
              transition={OVERLAY_TRANSITION}
              className="relative z-10 w-full max-w-[500px] bg-white rounded-[var(--bk-radius)] border border-[var(--bk-admin-rule)] p-6 space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[var(--bk-admin-rule)]">
                <h2
                  id="walkin-modal-title"
                  className="text-lg font-bold text-[#111827]"
                >
                  Registrar Novo Encaixe Manual
                </h2>
                <button
                  ref={walkInCloseRef}
                  type="button"
                  onClick={() => setWalkInOpen(false)}
                  aria-label="Fechar janela de novo encaixe"
                  className="w-9 h-9 rounded-[4px] border border-[var(--bk-admin-rule)] inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleCreateWalkIn} className="space-y-3.5">
                {walkInError && (
                  <div
                    role="alert"
                    className="p-3 rounded-[4px] bg-[var(--bk-danger-soft)] text-xs font-medium text-[var(--bk-danger)]"
                  >
                    {walkInError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="walkin-name"
                      className="block text-xs font-semibold mb-1"
                    >
                      Nome do cliente *
                    </label>
                    <input
                      id="walkin-name"
                      type="text"
                      required
                      value={walkInName}
                      onChange={(e) => setWalkInName(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-[4px] border border-[var(--bk-admin-rule)] text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="walkin-phone"
                      className="block text-xs font-semibold mb-1"
                    >
                      WhatsApp com DDD *
                    </label>
                    <input
                      id="walkin-phone"
                      type="tel"
                      required
                      value={walkInPhone}
                      onChange={(e) => setWalkInPhone(e.target.value)}
                      placeholder="(74) 99999-0000"
                      className="w-full min-h-[40px] px-3 rounded-[4px] border border-[var(--bk-admin-rule)] text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="walkin-service"
                    className="block text-xs font-semibold mb-1"
                  >
                    Serviço
                  </label>
                  <select
                    id="walkin-service"
                    value={walkInServiceId}
                    onChange={(e) => setWalkInServiceId(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-[4px] border border-[var(--bk-admin-rule)] text-xs"
                  >
                    {SERVICES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({formatBRL(s.price)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="walkin-pro"
                      className="block text-xs font-semibold mb-1"
                    >
                      Profissional
                    </label>
                    <select
                      id="walkin-pro"
                      value={walkInProId}
                      onChange={(e) => setWalkInProId(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded-[4px] border border-[var(--bk-admin-rule)] text-xs"
                    >
                      {PROFESSIONALS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="walkin-date"
                      className="block text-xs font-semibold mb-1"
                    >
                      Data
                    </label>
                    <select
                      id="walkin-date"
                      value={walkInDate}
                      onChange={(e) => setWalkInDate(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded-[4px] border border-[var(--bk-admin-rule)] text-xs"
                    >
                      {upcomingDates.map((d) => (
                        <option key={d.iso} value={d.iso}>
                          {d.dayMonth} ({d.isToday ? "Hoje" : d.weekdayShort})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="walkin-time"
                      className="block text-xs font-semibold mb-1"
                    >
                      Horário
                    </label>
                    <select
                      id="walkin-time"
                      value={effectiveWalkInTime}
                      onChange={(e) => setWalkInTime(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded-[4px] border border-[var(--bk-admin-rule)] text-xs"
                    >
                      {TIME_SLOTS.map((t) => {
                        const taken = walkInOccupiedSlots.has(t);
                        return (
                          <option key={t} value={t} disabled={taken}>
                            {taken ? `${t} (Ocupado)` : t}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="walkin-payment"
                    className="block text-xs font-semibold mb-1"
                  >
                    Forma de pagamento
                  </label>
                  <select
                    id="walkin-payment"
                    value={walkInPayment}
                    onChange={(e) =>
                      setWalkInPayment(e.target.value as PaymentMethodId)
                    }
                    className="w-full min-h-[40px] px-3 rounded-[4px] border border-[var(--bk-admin-rule)] text-xs"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setWalkInOpen(false)}
                    className="min-h-[40px] px-4 rounded-[4px] border border-[var(--bk-admin-rule)] text-xs font-medium cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={walkInSaving || !effectiveWalkInTime}
                    className="min-h-[40px] px-5 rounded-[4px] bg-[var(--bk-emerald)] text-white text-xs font-semibold cursor-pointer disabled:opacity-55"
                  >
                    {walkInSaving ? "Salvando..." : "Confirmar Encaixe"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
