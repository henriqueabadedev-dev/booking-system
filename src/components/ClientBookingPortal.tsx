"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  MapPin,
  MessageCircle,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  User,
} from "lucide-react";
import {
  PAYMENT_METHODS,
  PROFESSIONALS,
  SERVICES,
  STUDIO_INFO,
  TIME_SLOTS,
  formatBRL,
  type BookingRecord,
  type PaymentMethodId,
} from "@/data/studio";
import { StudioLogo } from "@/components/StudioLogo";
import { RoleSwitcherBar } from "@/components/RoleSwitcherBar";
import { EASE_OUT_QUART } from "@/lib/motion";
import { notifyBookingsChanged, subscribeToBookingsSync } from "@/lib/sync";

interface UpcomingDateOption {
  iso: string;
  weekdayShort: string;
  dayMonth: string;
  isToday: boolean;
}

interface OccupiedSlot {
  professionalId: string;
  date: string;
  time: string;
}

interface LookupMatch {
  id: string;
  protocol: string;
  clientName: string;
  serviceName: string;
  professionalName: string;
  date: string;
  time: string;
  paymentMethodLabel: string;
  finalPrice: number;
  status: BookingRecord["status"];
}

const SERVICE_CATEGORIES = [
  "Todos",
  "Corte & Visagismo",
  "Barba & Ritual",
  "Estética & Pele",
] as const;

const STATUS_LABELS: Record<
  BookingRecord["status"],
  { label: string; badgeClass: string }
> = {
  pending: {
    label: "Aguardando aprovação do estúdio",
    badgeClass:
      "bg-[var(--bk-amber-soft)] text-[var(--bk-amber)] border-[var(--bk-amber)]/30",
  },
  confirmed: {
    label: "Horário confirmado",
    badgeClass:
      "bg-[var(--bk-emerald-soft)] text-[var(--bk-emerald)] border-[var(--bk-emerald)]/30",
  },
  completed: {
    label: "Atendimento concluído",
    badgeClass:
      "bg-[var(--bk-bg-2)] text-[var(--bk-ink)] border-[var(--bk-rule-2)]",
  },
  cancelled: {
    label: "Cancelado",
    badgeClass:
      "bg-[var(--bk-danger-soft)] text-[var(--bk-danger)] border-[var(--bk-danger)]/30",
  },
};

export function ClientBookingPortal() {
  const shouldReduceMotion = useReducedMotion();

  const [upcomingDates, setUpcomingDates] = useState<UpcomingDateOption[]>([]);
  const [occupiedList, setOccupiedList] = useState<OccupiedSlot[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Booking wizard selections
  const [serviceCategory, setServiceCategory] =
    useState<(typeof SERVICE_CATEGORIES)[number]>("Todos");
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    SERVICES[0].id
  );
  const [selectedProfessionalId, setSelectedProfessionalId] = useState<string>(
    PROFESSIONALS[0].id
  );
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedTime, setSelectedTime] = useState<string>("16:30");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>("pix");

  // Client fields
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientNotes, setClientNotes] = useState("");
  const nameInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const confirmationCardRef = useRef<HTMLDivElement>(null);

  // Submission & confirmation states
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdBooking, setCreatedBooking] = useState<BookingRecord | null>(
    null
  );
  const [copiedPix, setCopiedPix] = useState(false);

  // Server-scoped reservation lookup
  const [lookupInput, setLookupInput] = useState("");
  const [lookupMatches, setLookupMatches] = useState<LookupMatch[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupSearched, setLookupSearched] = useState(false);

  const fetchAvailability = useCallback(() => {
    return fetch("/api/bookings?public=slots", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          setFetchError(
            "Não foi possível carregar os horários disponíveis no momento."
          );
          return;
        }
        const data = (await res.json()) as {
          occupied: OccupiedSlot[];
          upcomingDates: UpcomingDateOption[];
          stats: { pendingCount: number };
        };
        setFetchError(null);
        setOccupiedList(data.occupied);
        setUpcomingDates(data.upcomingDates);
        setPendingCount(data.stats.pendingCount);
        setSelectedDate((curr) => curr || data.upcomingDates[0]?.iso || "");
      })
      .catch(() => {
        setFetchError("Falha de conexão ao sincronizar a agenda do estúdio.");
      })
      .finally(() => {
        setLoadingSlots(false);
      });
  }, []);

  useEffect(() => {
    fetchAvailability();
    return subscribeToBookingsSync(() => {
      fetchAvailability();
    });
  }, [fetchAvailability]);

  useEffect(() => {
    if (createdBooking) {
      confirmationCardRef.current?.focus();
    }
  }, [createdBooking]);

  const runLookup = useCallback(async (queryValue: string) => {
    const q = queryValue.trim();
    if (q.length < 4) {
      setLookupMatches([]);
      setLookupSearched(false);
      return;
    }
    setLookupLoading(true);
    try {
      const res = await fetch(
        `/api/bookings?lookup=${encodeURIComponent(q)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as { matches: LookupMatch[] };
        setLookupMatches(data.matches);
        setLookupSearched(true);
      }
    } catch {
      setLookupMatches([]);
    } finally {
      setLookupLoading(false);
    }
  }, []);

  const activeService =
    SERVICES.find((s) => s.id === selectedServiceId) ?? SERVICES[0];
  const activeProfessional =
    PROFESSIONALS.find((p) => p.id === selectedProfessionalId) ??
    PROFESSIONALS[0];
  const activePayment =
    PAYMENT_METHODS.find((m) => m.id === paymentMethod) ?? PAYMENT_METHODS[0];

  const filteredServices = useMemo(() => {
    if (serviceCategory === "Todos") return SERVICES;
    return SERVICES.filter((s) => s.category === serviceCategory);
  }, [serviceCategory]);

  const activeDate = selectedDate || upcomingDates[0]?.iso || "";

  const occupiedSlots = useMemo(() => {
    const taken = new Set<string>();
    for (const b of occupiedList) {
      if (
        b.professionalId === selectedProfessionalId &&
        b.date === activeDate
      ) {
        taken.add(b.time);
      }
    }
    return taken;
  }, [occupiedList, selectedProfessionalId, activeDate]);

  const effectiveSelectedTime = occupiedSlots.has(selectedTime)
    ? TIME_SLOTS.find((slot) => !occupiedSlots.has(slot)) ?? ""
    : selectedTime;

  const finalPrice = Number(
    (activeService.price * (1 - activePayment.discountRate)).toFixed(2)
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!clientName.trim()) {
      setFormError("Preencha seu nome completo.");
      nameInputRef.current?.focus();
      return;
    }

    const phoneDigits = clientPhone.replace(/\D/g, "");
    if (phoneDigits.length < 10 || phoneDigits.length > 13) {
      setFormError(
        "Informe um WhatsApp válido com DDD (ex.: 74 99999-0000)."
      );
      phoneInputRef.current?.focus();
      return;
    }

    if (
      clientEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail.trim())
    ) {
      setFormError("Informe um e-mail válido ou deixe o campo opcional vazio.");
      emailInputRef.current?.focus();
      return;
    }

    if (!activeDate || !effectiveSelectedTime) {
      setFormError(
        "Não há horários livres neste dia para o profissional selecionado. Escolha outra data."
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName,
          clientPhone,
          clientEmail,
          clientNotes,
          serviceId: activeService.id,
          professionalId: activeProfessional.id,
          date: activeDate,
          time: effectiveSelectedTime,
          paymentMethod,
        }),
      });

      const payload = (await response.json()) as {
        booking?: BookingRecord;
        error?: string;
      };

      if (!response.ok || !payload.booking) {
        setFormError(
          payload.error ?? "Não foi possível concluir a solicitação."
        );
        return;
      }

      setCreatedBooking(payload.booking);
      setLookupInput(payload.booking.protocol);
      void runLookup(payload.booking.protocol);
      notifyBookingsChanged();
      await fetchAvailability();
    } catch {
      setFormError("Falha de conexão ao enviar sua reserva. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPix = async () => {
    try {
      await navigator.clipboard.writeText(STUDIO_INFO.pixKey);
      setCopiedPix(true);
      window.setTimeout(() => setCopiedPix(false), 1800);
    } catch {
      setCopiedPix(false);
    }
  };

  const formatDatePt = (iso: string) => {
    const parts = iso.split("-");
    if (parts.length !== 3) return iso || "Carregando...";
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  };

  const whatsappReceiptUrl = createdBooking
    ? `https://wa.me/${STUDIO_INFO.whatsappNumber}?text=${encodeURIComponent(
        [
          `Olá! Acabei de solicitar um agendamento pelo sistema online:`,
          "",
          `• *Protocolo:* ${createdBooking.protocol}`,
          `• *Cliente:* ${createdBooking.clientName}`,
          `• *Serviço:* ${createdBooking.serviceName}`,
          `• *Profissional:* ${createdBooking.professionalName}`,
          `• *Data e hora:* ${formatDatePt(createdBooking.date)} às ${createdBooking.time}`,
          `• *Pagamento:* ${createdBooking.paymentMethodLabel} (${formatBRL(createdBooking.finalPrice)})`,
        ].join("\n")
      )}`
    : "#";

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bk-bg)]">
      <RoleSwitcherBar currentRole="client" pendingCount={pendingCount} />

      <header className="sticky top-0 z-30 bg-[var(--bk-bg)]/95 backdrop-blur-md border-b border-[var(--bk-rule)]">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between gap-4">
          <a
            href="#topo"
            className="inline-flex items-center gap-3"
            aria-label={`${STUDIO_INFO.name} — Início`}
          >
            <StudioLogo variant="on-light" className="h-9 w-9 shrink-0" />
            <div className="leading-tight">
              <span className="bk-display block text-xl text-[var(--bk-ink)]">
                {STUDIO_INFO.name}
              </span>
              <span className="block text-[11px] text-[var(--bk-muted)]">
                {STUDIO_INFO.subtitle}
              </span>
            </div>
          </a>

          <nav
            aria-label="Navegação do estúdio"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--bk-ink-2)]"
          >
            <a
              href="#agendar"
              className="hover:text-[var(--bk-ink)] transition-colors duration-150"
            >
              Agendar horário
            </a>
            <a
              href="#consultar"
              className="hover:text-[var(--bk-ink)] transition-colors duration-150"
            >
              Consultar reserva
            </a>
            <a
              href="#estudio"
              className="hover:text-[var(--bk-ink)] transition-colors duration-150"
            >
              O Estúdio
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <a
              href="#agendar"
              className="inline-flex items-center justify-center min-h-[42px] px-5 rounded-[var(--bk-radius)] bg-[var(--bk-ink)] hover:bg-[var(--bk-emerald)] text-white text-sm font-medium active:scale-[0.98] transition-[background-color,transform] duration-150"
            >
              Reservar agora
            </a>
          </div>
        </div>
      </header>

      <main id="conteudo-principal" className="flex-1">
        {/* Editorial Hero */}
        <section
          id="topo"
          className="py-10 sm:py-14 lg:py-16 border-b border-[var(--bk-rule)]"
        >
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-10 lg:gap-12 items-center">
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, ease: EASE_OUT_QUART }}
                className="space-y-6 min-w-0"
              >
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--bk-brass-soft)] border border-[var(--bk-rule-2)] text-xs font-medium text-[var(--bk-brass)]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Agenda online integrada em tempo real com a recepção</span>
                </div>

                <h1 className="bk-display text-4xl sm:text-5xl lg:text-[3.45rem] leading-[1.05] text-[var(--bk-ink)] max-w-[16ch]">
                  Seu horário reservado sem fila e sem espera.
                </h1>

                <p className="text-base sm:text-lg leading-[1.65] text-[var(--bk-ink-2)] max-w-[50ch]">
                  Escolha o ritual, o especialista, o horário disponível e a
                  forma de pagamento. Sua solicitação chega na hora ao painel da
                  nossa equipe.
                </p>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                  <a
                    href="#agendar"
                    className="inline-flex items-center justify-center min-h-[48px] px-7 rounded-[var(--bk-radius)] bg-[var(--bk-emerald)] hover:bg-[var(--bk-emerald-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150"
                  >
                    Escolher serviço e horário
                  </a>
                  <a
                    href="#consultar"
                    className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-[var(--bk-radius)] border border-[var(--bk-rule-2)] bg-[var(--bk-surface)] hover:bg-[var(--bk-bg-2)] text-[var(--bk-ink)] text-sm font-medium transition-colors duration-150"
                  >
                    Acompanhar solicitação
                  </a>
                </div>

                <dl className="pt-5 border-t border-[var(--bk-rule)] grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-[var(--bk-muted)]">Pix online</dt>
                    <dd className="font-semibold text-[var(--bk-ink)] mt-0.5 tabular-nums">
                      5% de desconto
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--bk-muted)]">Especialistas</dt>
                    <dd className="font-semibold text-[var(--bk-ink)] mt-0.5">
                      3 cadeiras dedicadas
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--bk-muted)]">Atendimento</dt>
                    <dd className="font-semibold text-[var(--bk-ink)] mt-0.5">
                      Seg a Sáb, 9h–20h
                    </dd>
                  </div>
                </dl>
              </motion.div>

              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.36, ease: EASE_OUT_QUART }}
                className="min-w-0"
              >
                <div className="bk-photo-frame relative aspect-[16/10] w-full rounded-[var(--bk-radius)] border border-[var(--bk-rule)]">
                  <Image
                    src="/images/booking/studio-hero.jpg"
                    alt="Interior arquitetônico do estúdio Monteiro com bancadas em travertino, madeira nogueira e espelhos em arco de latão"
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 600px"
                    className="object-cover"
                  />
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Interactive 4-Step Booking Engine */}
        <section
          id="agendar"
          className="py-14 sm:py-20 border-b border-[var(--bk-rule)]"
        >
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8 space-y-8">
            <div className="max-w-[60ch] space-y-2">
              <h2 className="bk-display text-3xl sm:text-4xl text-[var(--bk-ink)]">
                Monte seu agendamento
              </h2>
              <p className="text-sm sm:text-base text-[var(--bk-muted)]">
                Os horários ocupados são bloqueados automaticamente conforme a
                agenda real de cada especialista.
              </p>
            </div>

            {fetchError && (
              <div
                role="alert"
                className="p-4 rounded-[var(--bk-radius)] bg-[var(--bk-danger-soft)] border border-[var(--bk-danger)]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[var(--bk-danger)]"
              >
                <div className="flex items-center gap-2 font-medium">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{fetchError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchAvailability()}
                  className="min-h-[36px] px-4 rounded-[4px] bg-[var(--bk-danger)] text-white text-xs font-semibold cursor-pointer self-start sm:self-center"
                >
                  Tentar novamente
                </button>
              </div>
            )}

            {createdBooking ? (
              <motion.div
                ref={confirmationCardRef}
                tabIndex={-1}
                role="status"
                data-testid="booking-confirmation-card"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.26, ease: EASE_OUT_QUART }}
                className="max-w-[760px] bg-[var(--bk-surface)] border border-[var(--bk-rule-2)] rounded-[var(--bk-radius)] p-6 sm:p-9 space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--bk-rule)]">
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-full bg-[var(--bk-emerald-soft)] text-[var(--bk-emerald)] inline-flex items-center justify-center shrink-0">
                      <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[var(--bk-emerald)]">
                        Solicitação enviada para a recepção
                      </p>
                      <h3 className="bk-display text-2xl text-[var(--bk-ink)]">
                        Reserva {createdBooking.protocol} registrada!
                      </h3>
                    </div>
                  </div>

                  <span className="bk-mono text-sm font-semibold px-3 py-1.5 rounded-[4px] bg-[var(--bk-amber-soft)] text-[var(--bk-amber)] border border-[var(--bk-amber)]/30 self-start sm:self-center">
                    Status: Pendente
                  </span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-[var(--bk-bg)] p-5 rounded-[var(--bk-radius)] border border-[var(--bk-rule)]">
                  <div>
                    <dt className="text-xs text-[var(--bk-muted)]">Cliente</dt>
                    <dd className="font-semibold text-[var(--bk-ink)] mt-0.5">
                      {createdBooking.clientName} ({createdBooking.clientPhone})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--bk-muted)]">
                      Data e Horário
                    </dt>
                    <dd className="bk-mono font-semibold text-[var(--bk-ink)] mt-0.5">
                      {formatDatePt(createdBooking.date)} às{" "}
                      {createdBooking.time}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--bk-muted)]">
                      Serviço & Especialista
                    </dt>
                    <dd className="font-semibold text-[var(--bk-ink)] mt-0.5">
                      {createdBooking.serviceName} •{" "}
                      {createdBooking.professionalName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--bk-muted)]">
                      Pagamento escolhido
                    </dt>
                    <dd className="font-semibold text-[var(--bk-ink)] mt-0.5 tabular-nums">
                      {createdBooking.paymentMethodLabel} —{" "}
                      {formatBRL(createdBooking.finalPrice)}
                    </dd>
                  </div>
                </dl>

                {createdBooking.paymentMethod === "pix" && (
                  <div className="rounded-[var(--bk-radius)] border border-[var(--bk-emerald)]/30 bg-[var(--bk-emerald-soft)]/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-[var(--bk-emerald)] flex items-center gap-1.5">
                        <QrCode className="h-4 w-4" aria-hidden="true" />
                        <span>Chave Pix para garantir os 5% de desconto:</span>
                      </p>
                      <p className="bk-mono text-sm text-[var(--bk-ink)]">
                        {STUDIO_INFO.pixKey}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyPix}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 rounded-[4px] bg-[var(--bk-surface)] border border-[var(--bk-rule-2)] text-xs font-semibold text-[var(--bk-ink)] cursor-pointer hover:bg-[var(--bk-bg)]"
                    >
                      {copiedPix ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[var(--bk-emerald)]" />
                          <span>Chave copiada</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copiar chave Pix</span>
                        </>
                      )}
                    </button>
                    <span className="sr-only" aria-live="polite">
                      {copiedPix ? "Chave Pix copiada." : ""}
                    </span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-2">
                  <Link
                    href="/admin"
                    data-testid="goto-admin-after-booking"
                    className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-[var(--bk-radius)] bg-[var(--bk-dark)] hover:bg-[var(--bk-emerald)] text-white text-sm font-semibold transition-colors duration-150"
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Ver chegada no Painel do Administrador</span>
                  </Link>

                  <a
                    href={whatsappReceiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-[var(--bk-radius)] bg-[var(--bk-emerald)] hover:bg-[var(--bk-emerald-hover)] text-white text-sm font-semibold transition-colors duration-150"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Enviar comprovante no WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setCreatedBooking(null);
                      setClientNotes("");
                    }}
                    className="inline-flex items-center justify-center min-h-[46px] px-4 rounded-[var(--bk-radius)] border border-[var(--bk-rule-2)] text-sm font-medium text-[var(--bk-ink-2)] hover:bg-[var(--bk-bg-2)] cursor-pointer"
                  >
                    Fazer outro agendamento
                  </button>
                </div>
              </motion.div>
            ) : (
              <form
                onSubmit={handleSubmit}
                data-testid="client-booking-form"
                className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.85fr)] gap-8 items-start"
                noValidate
              >
                <div className="space-y-8">
                  {/* Step 1: Service */}
                  <div className="bg-[var(--bk-surface)] border border-[var(--bk-rule)] rounded-[var(--bk-radius)] p-5 sm:p-7 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <h3 className="text-base font-semibold text-[var(--bk-ink)]">
                        1. Escolha o serviço
                      </h3>
                      <div
                        role="group"
                        aria-label="Filtrar categoria de serviço"
                        className="flex items-center gap-1.5 flex-wrap"
                      >
                        {SERVICE_CATEGORIES.map((cat) => {
                          const active = serviceCategory === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                setServiceCategory(cat);
                                const matching =
                                  cat === "Todos"
                                    ? SERVICES
                                    : SERVICES.filter((s) => s.category === cat);
                                if (
                                  matching.length > 0 &&
                                  !matching.some(
                                    (s) => s.id === selectedServiceId
                                  )
                                ) {
                                  setSelectedServiceId(matching[0].id);
                                }
                              }}
                              className={`min-h-[32px] px-3 rounded-[4px] text-xs font-medium cursor-pointer transition-colors duration-150 ${
                                active
                                  ? "bg-[var(--bk-ink)] text-white"
                                  : "bg-[var(--bk-bg)] text-[var(--bk-ink-2)] hover:bg-[var(--bk-bg-2)]"
                              }`}
                            >
                              {cat}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {filteredServices.map((service) => {
                        const selected = service.id === activeService.id;
                        return (
                          <button
                            key={service.id}
                            type="button"
                            data-testid={`service-option-${service.id}`}
                            aria-pressed={selected}
                            onClick={() => setSelectedServiceId(service.id)}
                            className={`text-left p-4 rounded-[var(--bk-radius)] border cursor-pointer transition-[border-color,background-color] duration-150 flex flex-col justify-between gap-3 ${
                              selected
                                ? "border-[var(--bk-emerald)] bg-[var(--bk-emerald-soft)]/55 ring-1 ring-[var(--bk-emerald)]"
                                : "border-[var(--bk-rule)] bg-[var(--bk-bg)]/50 hover:border-[var(--bk-rule-2)] hover:bg-[var(--bk-bg)]"
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-sm font-semibold text-[var(--bk-ink)]">
                                  {service.name}
                                </span>
                                {service.popular && (
                                  <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-[4px] bg-[var(--bk-brass-soft)] text-[var(--bk-brass)]">
                                    Popular
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[var(--bk-muted)] leading-relaxed">
                                {service.description}
                              </p>
                            </div>

                            <div className="flex items-center justify-between pt-2 border-t border-[var(--bk-rule)]/70 text-xs">
                              <span className="inline-flex items-center gap-1 text-[var(--bk-muted)]">
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{service.durationMinutes} min</span>
                              </span>
                              <span className="bk-mono font-semibold text-sm text-[var(--bk-ink)]">
                                {formatBRL(service.price)}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 2: Specialist */}
                  <div className="bg-[var(--bk-surface)] border border-[var(--bk-rule)] rounded-[var(--bk-radius)] p-5 sm:p-7 space-y-4">
                    <h3 className="text-base font-semibold text-[var(--bk-ink)]">
                      2. Escolha o especialista
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {PROFESSIONALS.map((pro) => {
                        const selected = pro.id === activeProfessional.id;
                        return (
                          <button
                            key={pro.id}
                            type="button"
                            data-testid={`pro-option-${pro.id}`}
                            aria-pressed={selected}
                            onClick={() => setSelectedProfessionalId(pro.id)}
                            className={`text-left p-4 rounded-[var(--bk-radius)] border cursor-pointer transition-[border-color,background-color] duration-150 space-y-2.5 ${
                              selected
                                ? "border-[var(--bk-emerald)] bg-[var(--bk-emerald-soft)]/55 ring-1 ring-[var(--bk-emerald)]"
                                : "border-[var(--bk-rule)] bg-[var(--bk-bg)]/50 hover:border-[var(--bk-rule-2)]"
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="w-9 h-9 rounded-full bg-[var(--bk-ink)] text-white text-xs font-semibold inline-flex items-center justify-center shrink-0">
                                {pro.initials}
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[var(--bk-ink)] truncate">
                                  {pro.name}
                                </p>
                                <p className="text-[11px] text-[var(--bk-brass)] font-medium truncate">
                                  {pro.role}
                                </p>
                              </div>
                            </div>
                            <p className="text-xs text-[var(--bk-muted)] leading-snug">
                              {pro.specialties}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 3: Date & Real-Time Slot */}
                  <div className="bg-[var(--bk-surface)] border border-[var(--bk-rule)] rounded-[var(--bk-radius)] p-5 sm:p-7 space-y-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-semibold text-[var(--bk-ink)]">
                        3. Data e horário disponível
                      </h3>
                      {loadingSlots && (
                        <span className="text-xs text-[var(--bk-muted)]">
                          Sincronizando agenda...
                        </span>
                      )}
                    </div>

                    {upcomingDates.length > 0 && (
                      <div
                        role="group"
                        aria-label="Selecionar data"
                        className="grid grid-cols-3 sm:grid-cols-7 gap-2"
                      >
                        {upcomingDates.map((d) => {
                          const selected = d.iso === activeDate;
                          return (
                            <button
                              key={d.iso}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => setSelectedDate(d.iso)}
                              className={`py-2.5 px-2 rounded-[var(--bk-radius)] border text-center cursor-pointer transition-[border-color,background-color,color] duration-150 ${
                                selected
                                  ? "border-[var(--bk-ink)] bg-[var(--bk-ink)] text-white"
                                  : "border-[var(--bk-rule)] bg-[var(--bk-bg)]/60 text-[var(--bk-ink)] hover:border-[var(--bk-rule-2)]"
                              }`}
                            >
                              <span
                                className={`block text-[11px] capitalize ${
                                  selected
                                    ? "text-white/80"
                                    : "text-[var(--bk-muted)]"
                                }`}
                              >
                                {d.isToday ? "Hoje" : d.weekdayShort}
                              </span>
                              <span className="bk-mono block text-sm font-semibold mt-0.5">
                                {d.dayMonth}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div
                      role="group"
                      aria-label="Selecionar horário"
                      className="grid grid-cols-2 sm:grid-cols-5 gap-2.5"
                    >
                      {TIME_SLOTS.map((slot) => {
                        const isOccupied = occupiedSlots.has(slot);
                        const isSelected =
                          !isOccupied && effectiveSelectedTime === slot;

                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={isOccupied}
                            data-testid={`time-slot-${slot}`}
                            aria-pressed={isSelected}
                            onClick={() => setSelectedTime(slot)}
                            className={`min-h-[42px] px-3 rounded-[var(--bk-radius)] border bk-mono text-xs font-medium transition-[border-color,background-color,color] duration-150 ${
                              isOccupied
                                ? "border-[var(--bk-rule)] bg-[var(--bk-bg-2)] text-[var(--bk-muted)] line-through cursor-not-allowed"
                                : isSelected
                                ? "border-[var(--bk-emerald)] bg-[var(--bk-emerald)] text-white cursor-pointer"
                                : "border-[var(--bk-rule-2)] bg-[var(--bk-surface)] text-[var(--bk-ink)] hover:bg-[var(--bk-bg)] cursor-pointer"
                            }`}
                          >
                            {isOccupied ? `${slot} • Ocupado` : slot}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 4: Client Details + Payment Method */}
                  <div className="bg-[var(--bk-surface)] border border-[var(--bk-rule)] rounded-[var(--bk-radius)] p-5 sm:p-7 space-y-5">
                    <h3 className="text-base font-semibold text-[var(--bk-ink)]">
                      4. Seus dados e forma de pagamento
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="bk-client-name"
                          className="block text-xs font-semibold text-[var(--bk-ink)] mb-1.5"
                        >
                          Nome completo *
                        </label>
                        <input
                          ref={nameInputRef}
                          id="bk-client-name"
                          data-testid="input-client-name"
                          type="text"
                          required
                          aria-invalid={
                            Boolean(formError && !clientName.trim()) || undefined
                          }
                          aria-describedby={
                            formError ? "booking-form-error" : undefined
                          }
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="Ex.: Lucas Almeida"
                          className="w-full min-h-[44px] px-3.5 rounded-[var(--bk-radius)] border border-[var(--bk-rule-2)] bg-[var(--bk-bg)]/60 focus:bg-[var(--bk-surface)] text-sm text-[var(--bk-ink)]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="bk-client-phone"
                          className="block text-xs font-semibold text-[var(--bk-ink)] mb-1.5"
                        >
                          WhatsApp com DDD *
                        </label>
                        <input
                          ref={phoneInputRef}
                          id="bk-client-phone"
                          data-testid="input-client-phone"
                          type="tel"
                          required
                          aria-invalid={
                            Boolean(
                              formError &&
                                clientPhone.replace(/\D/g, "").length < 10
                            ) || undefined
                          }
                          aria-describedby={
                            formError ? "booking-form-error" : undefined
                          }
                          value={clientPhone}
                          onChange={(e) => setClientPhone(e.target.value)}
                          placeholder="(74) 99999-0000"
                          className="w-full min-h-[44px] px-3.5 rounded-[var(--bk-radius)] border border-[var(--bk-rule-2)] bg-[var(--bk-bg)]/60 focus:bg-[var(--bk-surface)] text-sm text-[var(--bk-ink)]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="bk-client-email"
                          className="block text-xs font-semibold text-[var(--bk-ink)] mb-1.5"
                        >
                          E-mail (opcional)
                        </label>
                        <input
                          ref={emailInputRef}
                          id="bk-client-email"
                          type="email"
                          value={clientEmail}
                          onChange={(e) => setClientEmail(e.target.value)}
                          placeholder="cliente@email.com"
                          className="w-full min-h-[44px] px-3.5 rounded-[var(--bk-radius)] border border-[var(--bk-rule-2)] bg-[var(--bk-bg)]/60 focus:bg-[var(--bk-surface)] text-sm text-[var(--bk-ink)]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="bk-client-notes"
                          className="block text-xs font-semibold text-[var(--bk-ink)] mb-1.5"
                        >
                          Preferência ou observação (opcional)
                        </label>
                        <input
                          id="bk-client-notes"
                          type="text"
                          value={clientNotes}
                          onChange={(e) => setClientNotes(e.target.value)}
                          placeholder="Ex.: Bebida gelada, preferência por tesoura"
                          className="w-full min-h-[44px] px-3.5 rounded-[var(--bk-radius)] border border-[var(--bk-rule-2)] bg-[var(--bk-bg)]/60 focus:bg-[var(--bk-surface)] text-sm text-[var(--bk-ink)]"
                        />
                      </div>
                    </div>

                    <fieldset className="pt-2 space-y-2.5">
                      <legend className="text-xs font-semibold text-[var(--bk-ink)]">
                        Forma de pagamento *
                      </legend>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {PAYMENT_METHODS.map((method) => {
                          const active = paymentMethod === method.id;
                          const Icon =
                            method.id === "pix"
                              ? QrCode
                              : method.id === "credit_card"
                              ? CreditCard
                              : Store;

                          return (
                            <button
                              key={method.id}
                              type="button"
                              data-testid={`payment-option-${method.id}`}
                              aria-pressed={active}
                              onClick={() => setPaymentMethod(method.id)}
                              className={`text-left p-4 rounded-[var(--bk-radius)] border cursor-pointer transition-[border-color,background-color] duration-150 space-y-1.5 ${
                                active
                                  ? "border-[var(--bk-emerald)] bg-[var(--bk-emerald-soft)]/60 ring-1 ring-[var(--bk-emerald)]"
                                  : "border-[var(--bk-rule)] bg-[var(--bk-bg)]/50 hover:border-[var(--bk-rule-2)]"
                              }`}
                            >
                              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--bk-ink)]">
                                <Icon
                                  className="h-4 w-4 text-[var(--bk-emerald)] shrink-0"
                                  aria-hidden="true"
                                />
                                <span>{method.shortLabel}</span>
                              </div>
                              <p className="text-[11px] text-[var(--bk-muted)] leading-snug">
                                {method.helper}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                  </div>
                </div>

                {/* Sticky Right Summary Card */}
                <aside className="lg:sticky lg:top-24 bg-[var(--bk-surface)] border border-[var(--bk-rule-2)] rounded-[var(--bk-radius)] p-6 space-y-5">
                  <div className="pb-4 border-b border-[var(--bk-rule)]">
                    <p className="text-xs font-medium text-[var(--bk-brass)]">
                      Resumo da solicitação
                    </p>
                    <h3 className="bk-display text-2xl text-[var(--bk-ink)] mt-0.5">
                      {activeService.name}
                    </h3>
                  </div>

                  <dl className="space-y-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--bk-muted)] flex items-center gap-1.5">
                        <User className="h-4 w-4" aria-hidden="true" />
                        <span>Especialista</span>
                      </dt>
                      <dd className="font-medium text-[var(--bk-ink)]">
                        {activeProfessional.name}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--bk-muted)] flex items-center gap-1.5">
                        <Calendar className="h-4 w-4" aria-hidden="true" />
                        <span>Data e hora</span>
                      </dt>
                      <dd className="bk-mono font-medium text-[var(--bk-ink)]">
                        {formatDatePt(activeDate)}{" "}
                        {effectiveSelectedTime
                          ? `• ${effectiveSelectedTime}`
                          : "• Sem vaga"}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--bk-muted)] flex items-center gap-1.5">
                        <Clock className="h-4 w-4" aria-hidden="true" />
                        <span>Duração</span>
                      </dt>
                      <dd className="tabular-nums text-[var(--bk-ink)]">
                        {activeService.durationMinutes} minutos
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--bk-muted)]">Pagamento</dt>
                      <dd className="font-medium text-[var(--bk-ink)]">
                        {activePayment.shortLabel}
                      </dd>
                    </div>
                  </dl>

                  <div className="pt-4 border-t border-[var(--bk-rule)] space-y-1.5 tabular-nums">
                    {activePayment.discountRate > 0 && (
                      <div className="flex items-center justify-between text-xs text-[var(--bk-emerald)]">
                        <span>Desconto Pix (5%)</span>
                        <span>
                          - {formatBRL(activeService.price - finalPrice)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-baseline justify-between">
                      <span className="text-sm font-semibold text-[var(--bk-ink)]">
                        Total a pagar
                      </span>
                      <span className="bk-mono text-2xl font-bold text-[var(--bk-ink)]">
                        {formatBRL(finalPrice)}
                      </span>
                    </div>
                  </div>

                  {formError && (
                    <div
                      id="booking-form-error"
                      role="alert"
                      data-testid="booking-form-error"
                      className="p-3.5 rounded-[var(--bk-radius)] bg-[var(--bk-danger-soft)] border border-[var(--bk-danger)]/30 text-xs text-[var(--bk-danger)] font-medium"
                    >
                      {formError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      loadingSlots ||
                      Boolean(fetchError) ||
                      !effectiveSelectedTime
                    }
                    data-testid="submit-booking-button"
                    className="w-full inline-flex items-center justify-center min-h-[48px] px-6 rounded-[var(--bk-radius)] bg-[var(--bk-emerald)] hover:bg-[var(--bk-emerald-hover)] disabled:opacity-55 text-white text-sm font-semibold cursor-pointer active:scale-[0.98] transition-[background-color,transform] duration-150"
                  >
                    {submitting
                      ? "Registrando solicitação..."
                      : "Confirmar solicitação de horário"}
                  </button>

                  <p className="text-[11px] text-[var(--bk-muted)] text-center leading-relaxed">
                    Sua reserva aparece instantaneamente no{" "}
                    <Link
                      href="/admin"
                      className="underline font-medium text-[var(--bk-ink)]"
                    >
                      Painel Admin
                    </Link>{" "}
                    com nome, serviço e pagamento.
                  </p>
                </aside>
              </form>
            )}
          </div>
        </section>

        {/* Live Scoped Booking Status Lookup */}
        <section
          id="consultar"
          className="py-14 sm:py-18 bg-[var(--bk-bg-2)] border-b border-[var(--bk-rule)]"
        >
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-8 items-start">
              <div className="space-y-2.5">
                <h2 className="bk-display text-2xl sm:text-3xl text-[var(--bk-ink)]">
                  Consultar status da minha reserva
                </h2>
                <p className="text-sm text-[var(--bk-ink-2)] leading-relaxed max-w-[46ch]">
                  Informe o código exato do seu protocolo (ex.:{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setLookupInput("RES-4810");
                      void runLookup("RES-4810");
                    }}
                    className="bk-mono underline font-medium text-[var(--bk-ink)] cursor-pointer"
                  >
                    RES-4810
                  </button>
                  ) ou seu WhatsApp completo com DDD para acompanhar a aprovação.
                </p>
              </div>

              <div className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runLookup(lookupInput);
                  }}
                  className="flex flex-col sm:flex-row gap-2.5"
                >
                  <div className="relative flex-1">
                    <label htmlFor="lookup-booking-input" className="sr-only">
                      Protocolo completo ou WhatsApp com DDD
                    </label>
                    <Search
                      className="h-4 w-4 text-[var(--bk-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="lookup-booking-input"
                      data-testid="lookup-booking-input"
                      type="search"
                      value={lookupInput}
                      onChange={(e) => setLookupInput(e.target.value)}
                      placeholder="Ex.: RES-4810 ou (74) 99912-4410"
                      className="w-full min-h-[46px] pl-10 pr-4 rounded-[var(--bk-radius)] border border-[var(--bk-rule-2)] bg-[var(--bk-surface)] text-sm text-[var(--bk-ink)]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="min-h-[46px] px-5 rounded-[var(--bk-radius)] bg-[var(--bk-ink)] hover:bg-[var(--bk-emerald)] text-white text-xs font-semibold cursor-pointer transition-colors duration-150"
                  >
                    {lookupLoading ? "Consultando..." : "Consultar"}
                  </button>
                </form>

                <div aria-live="polite" className="space-y-2.5">
                  {lookupSearched && lookupMatches.length === 0 && (
                    <p className="text-xs text-[var(--bk-muted)] bg-[var(--bk-surface)] border border-[var(--bk-rule)] p-4 rounded-[var(--bk-radius)]">
                      Nenhuma solicitação encontrada para “{lookupInput}”.
                      Confira o protocolo completo ou o WhatsApp com DDD.
                    </p>
                  )}

                  {lookupMatches.map((item) => {
                    const st = STATUS_LABELS[item.status];
                    return (
                      <div
                        key={item.id}
                        data-testid={`lookup-result-${item.protocol}`}
                        className="bg-[var(--bk-surface)] border border-[var(--bk-rule)] rounded-[var(--bk-radius)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5">
                          <p className="text-xs bk-mono font-semibold text-[var(--bk-brass)]">
                            {item.protocol} • {formatDatePt(item.date)} às{" "}
                            {item.time}
                          </p>
                          <p className="text-sm font-semibold text-[var(--bk-ink)]">
                            {item.serviceName}
                          </p>
                          <p className="text-xs text-[var(--bk-muted)]">
                            Cliente: {item.clientName} • Profissional:{" "}
                            {item.professionalName} • {item.paymentMethodLabel}{" "}
                            ({formatBRL(item.finalPrice)})
                          </p>
                        </div>
                        <span
                          className={`text-xs font-semibold px-3 py-1.5 rounded-[4px] border shrink-0 self-start sm:self-center ${st.badgeClass}`}
                        >
                          {st.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Studio Experience Section */}
        <section
          id="estudio"
          className="py-14 sm:py-20 border-b border-[var(--bk-rule)]"
        >
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-10 items-center">
              <div className="bk-photo-frame relative aspect-[4/3] w-full rounded-[var(--bk-radius)] border border-[var(--bk-rule)]">
                <Image
                  src="/images/booking/precision-service.jpg"
                  alt="Especialista realizando corte de precisão na tesoura em ambiente com acabamento em madeira e pedra"
                  fill
                  sizes="(max-width: 1024px) 100vw, 520px"
                  className="object-cover"
                />
              </div>

              <div className="space-y-5">
                <h2 className="bk-display text-3xl sm:text-4xl text-[var(--bk-ink)]">
                  Pontualidade britânica e cuidado artesanal.
                </h2>
                <p className="text-base leading-[1.7] text-[var(--bk-ink-2)] max-w-[54ch]">
                  Nosso sistema foi desenhado para respeitar a sua agenda: cada
                  cadeira trabalha com intervalo de preparação e higienização,
                  garantindo que você seja atendido exatamente no minuto
                  reservado.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded-[var(--bk-radius)] bg-[var(--bk-surface)] border border-[var(--bk-rule)] space-y-1">
                    <p className="text-sm font-semibold text-[var(--bk-ink)]">
                      Confirmação imediata
                    </p>
                    <p className="text-xs text-[var(--bk-muted)] leading-relaxed">
                      Assim que a recepção aprova no painel, o status atualiza
                      automaticamente e você pode receber aviso pelo WhatsApp.
                    </p>
                  </div>
                  <div className="p-4 rounded-[var(--bk-radius)] bg-[var(--bk-surface)] border border-[var(--bk-rule)] space-y-1">
                    <p className="text-sm font-semibold text-[var(--bk-ink)]">
                      Flexibilidade de pagamento
                    </p>
                    <p className="text-xs text-[var(--bk-muted)] leading-relaxed">
                      Garanta 5% de desconto pagando via Pix antecipado ou
                      acerte diretamente na recepção após o atendimento.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[var(--bk-dark)] text-white/80">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-12 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <StudioLogo variant="on-dark" className="h-9 w-9 shrink-0" />
            <div className="text-xs space-y-0.5">
              <p className="text-sm font-semibold text-white">
                {STUDIO_INFO.name} — {STUDIO_INFO.subtitle}
              </p>
              <p className="flex items-center gap-1.5 text-white/65">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {STUDIO_INFO.address} • {STUDIO_INFO.hours}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <Link
              href="/admin"
              className="px-4 py-2.5 rounded-[var(--bk-radius)] bg-white/10 hover:bg-white/20 text-white font-medium transition-colors duration-150"
            >
              Acessar Painel do Administrador
            </Link>
            <a
              href={`https://wa.me/${STUDIO_INFO.whatsappNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-[var(--bk-radius)] bg-[var(--bk-emerald)] hover:bg-[var(--bk-emerald-hover)] text-white font-medium transition-colors duration-150"
            >
              WhatsApp: {STUDIO_INFO.whatsappDisplay}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
