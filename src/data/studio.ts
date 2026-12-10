export type PaymentMethodId = "pix" | "credit_card" | "in_person";

export type BookingStatus = "pending" | "confirmed" | "completed" | "cancelled";

export type PaymentStatus =
  | "awaiting_pix"
  | "paid"
  | "pay_on_site"
  | "refunded";

export interface StudioService {
  id: string;
  name: string;
  category: "Corte & Visagismo" | "Barba & Ritual" | "Estética & Pele";
  durationMinutes: number;
  price: number;
  description: string;
  popular?: boolean;
}

export interface StudioProfessional {
  id: string;
  name: string;
  role: string;
  initials: string;
  specialties: string;
  experience: string;
}

export interface BookingRecord {
  id: string;
  protocol: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  clientNotes?: string;
  serviceId: string;
  serviceName: string;
  durationMinutes: number;
  professionalId: string;
  professionalName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  paymentMethod: PaymentMethodId;
  paymentMethodLabel: string;
  paymentStatus: PaymentStatus;
  originalPrice: number;
  finalPrice: number;
  status: BookingStatus;
  createdAt: string;
  adminNote?: string;
}

export const STUDIO_INFO = {
  name: "Monteiro",
  subtitle: "Grooming & Estética",
  address: "Av. Principal, 420 — Sala 02, Centro",
  hours: "Seg a Sáb, 09h às 20h",
  whatsappNumber: "5574999792305",
  whatsappDisplay: "(74) 99979-2305",
  pixKey: "financeiro@monteirostudio.com.br",
} as const;

export const SERVICES: StudioService[] = [
  {
    id: "corte-visagismo",
    name: "Corte de Precisão & Visagismo",
    category: "Corte & Visagismo",
    durationMinutes: 45,
    price: 95,
    description:
      "Análise de formato de rosto, corte na tesoura e máquina, lavagem revigorante e finalização com pomada fosca.",
    popular: true,
  },
  {
    id: "ritual-completo",
    name: "Ritual Completo (Corte + Barba + Ozônio)",
    category: "Barba & Ritual",
    durationMinutes: 75,
    price: 155,
    description:
      "Experiência assinatura com corte personalizado, vapor de ozônio, toalha quente aromática, navalha e hidratação.",
    popular: true,
  },
  {
    id: "barba-toalha-quente",
    name: "Barba Tradicional com Toalha Quente",
    category: "Barba & Ritual",
    durationMinutes: 35,
    price: 70,
    description:
      "Alinhamento geométrico, espuma aquecida, lâmina descartável premium e óleo calmante pós-barba.",
  },
  {
    id: "limpeza-facial-revitalizacao",
    name: "Protocolo Facial & Revitalização",
    category: "Estética & Pele",
    durationMinutes: 50,
    price: 130,
    description:
      "Esfoliação enzimática, controle de oleosidade, máscara de argila vulcânica e massagem craniana relaxante.",
  },
  {
    id: "camuflagem-grisalhos",
    name: "Camuflagem Sutil de Grisalhos",
    category: "Corte & Visagismo",
    durationMinutes: 45,
    price: 115,
    description:
      "Tonalização natural em 10 minutos sem aspecto artificial, preservando a textura original dos fios.",
  },
  {
    id: "terapia-capilar",
    name: "Terapia Capilar Antiqueda & Couro",
    category: "Estética & Pele",
    durationMinutes: 40,
    price: 120,
    description:
      "Oxigenação do couro cabeludo, alta frequência e aplicação de tônico fortalecedor.",
  },
];

export const PROFESSIONALS: StudioProfessional[] = [
  {
    id: "rafael-monteiro",
    name: "Rafael Monteiro",
    role: "Diretor & Mestre Visagista",
    initials: "RM",
    specialties: "Corte na tesoura, visagismo e ritual completo",
    experience: "12 anos de experiência",
  },
  {
    id: "lucas-andrade",
    name: "Lucas Andrade",
    role: "Especialista em Barbearia Clássica",
    initials: "LA",
    specialties: "Degradê preciso, navalha e camuflagem",
    experience: "8 anos de experiência",
  },
  {
    id: "marina-costa",
    name: "Marina Costa",
    role: "Terapeuta Capilar & Estética",
    initials: "MC",
    specialties: "Protocolos faciais, ozonioterapia e saúde capilar",
    experience: "9 anos de experiência",
  },
];

export const TIME_SLOTS: string[] = [
  "09:00",
  "10:00",
  "11:00",
  "13:30",
  "14:30",
  "15:30",
  "16:30",
  "17:30",
  "18:30",
  "19:30",
];

export const PAYMENT_METHODS: {
  id: PaymentMethodId;
  label: string;
  shortLabel: string;
  helper: string;
  discountRate: number;
}[] = [
  {
    id: "pix",
    label: "Pix Antecipado (5% de desconto)",
    shortLabel: "Pix (5% off)",
    helper: "Gera chave Pix imediata e garante 5% de desconto no valor.",
    discountRate: 0.05,
  },
  {
    id: "credit_card",
    label: "Cartão de Crédito Online",
    shortLabel: "Cartão de Crédito",
    helper: "Pré-reserva no cartão sem taxas extras.",
    discountRate: 0,
  },
  {
    id: "in_person",
    label: "Pagar na Recepção (No dia)",
    shortLabel: "No local",
    helper: "Pague presencialmente por Pix, cartão ou dinheiro após o serviço.",
    discountRate: 0,
  },
];

export function formatBRL(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function getUpcomingDates(daysCount = 7): {
  iso: string;
  weekdayShort: string;
  dayMonth: string;
  isToday: boolean;
}[] {
  const formatterWeekday = new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
  });
  const formatterDayMonth = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  });

  const base = new Date();
  base.setHours(12, 0, 0, 0);

  const result: {
    iso: string;
    weekdayShort: string;
    dayMonth: string;
    isToday: boolean;
  }[] = [];

  let offset = 0;
  while (result.length < daysCount && offset < 14) {
    const d = new Date(base);
    d.setDate(base.getDate() + offset);
    // Skip Sundays (0)
    if (d.getDay() !== 0) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      result.push({
        iso: `${yyyy}-${mm}-${dd}`,
        weekdayShort: formatterWeekday.format(d).replace(".", ""),
        dayMonth: formatterDayMonth.format(d),
        isToday: offset === 0,
      });
    }
    offset++;
  }

  return result;
}
