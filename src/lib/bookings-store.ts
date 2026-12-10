import { promises as fs } from "fs";
import os from "os";
import path from "path";
import {
  PAYMENT_METHODS,
  PROFESSIONALS,
  SERVICES,
  TIME_SLOTS,
  type BookingRecord,
  type BookingStatus,
  type PaymentMethodId,
  type PaymentStatus,
} from "@/data/studio";

const BUNDLED_DATA_DIR = path.join(process.cwd(), "data");
const BUNDLED_BOOKINGS_FILE = path.join(BUNDLED_DATA_DIR, "bookings.json");
const WRITABLE_DATA_DIR =
  process.env.VERCEL === "1" ? path.join(os.tmpdir(), "monteiro-booking-data") : BUNDLED_DATA_DIR;
const BOOKINGS_FILE = path.join(WRITABLE_DATA_DIR, "bookings.json");

const VALID_STATUSES: Set<BookingStatus> = new Set([
  "pending",
  "confirmed",
  "completed",
  "cancelled",
]);

const VALID_PAYMENT_STATUSES: Set<PaymentStatus> = new Set([
  "awaiting_pix",
  "paid",
  "pay_on_site",
  "refunded",
]);

let writeQueue: Promise<void> = Promise.resolve();

function enqueueExclusive<T>(work: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(work, work);
  writeQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

function getLocalIsoDate(dayOffset = 0): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + dayOffset);
  if (d.getDay() === 0) {
    d.setDate(d.getDate() + 1);
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function buildSeedBookings(): BookingRecord[] {
  const today = getLocalIsoDate(0);
  const tomorrow = getLocalIsoDate(1);
  const now = new Date().toISOString();

  return [
    {
      id: "bk-seed-1",
      protocol: "RES-4810",
      clientName: "Henrique Vasconcelos",
      clientPhone: "(74) 99912-4410",
      clientEmail: "henrique.v@email.com",
      clientNotes: "Deixar lateral na tesoura, tenho reunião às 16h.",
      serviceId: "ritual-completo",
      serviceName: "Ritual Completo (Corte + Barba + Ozônio)",
      durationMinutes: 75,
      professionalId: "rafael-monteiro",
      professionalName: "Rafael Monteiro",
      date: today,
      time: "14:30",
      paymentMethod: "pix",
      paymentMethodLabel: "Pix (5% off)",
      paymentStatus: "awaiting_pix",
      originalPrice: 155,
      finalPrice: 147.25,
      status: "pending",
      createdAt: now,
    },
    {
      id: "bk-seed-2",
      protocol: "RES-4809",
      clientName: "Gabriel Sampaio",
      clientPhone: "(74) 99844-1920",
      clientNotes: "Primeira vez no estúdio.",
      serviceId: "corte-visagismo",
      serviceName: "Corte de Precisão & Visagismo",
      durationMinutes: 45,
      professionalId: "lucas-andrade",
      professionalName: "Lucas Andrade",
      date: today,
      time: "15:30",
      paymentMethod: "in_person",
      paymentMethodLabel: "No local",
      paymentStatus: "pay_on_site",
      originalPrice: 95,
      finalPrice: 95,
      status: "pending",
      createdAt: now,
    },
    {
      id: "bk-seed-3",
      protocol: "RES-4805",
      clientName: "Matheus Oliveira",
      clientPhone: "(74) 99961-7032",
      clientEmail: "matheus.oli@email.com",
      serviceId: "limpeza-facial-revitalizacao",
      serviceName: "Protocolo Facial & Revitalização",
      durationMinutes: 50,
      professionalId: "marina-costa",
      professionalName: "Marina Costa",
      date: today,
      time: "11:00",
      paymentMethod: "credit_card",
      paymentMethodLabel: "Cartão de Crédito",
      paymentStatus: "paid",
      originalPrice: 130,
      finalPrice: 130,
      status: "confirmed",
      createdAt: now,
    },
    {
      id: "bk-seed-4",
      protocol: "RES-4802",
      clientName: "Rodrigo Alencar",
      clientPhone: "(74) 99125-8840",
      serviceId: "corte-visagismo",
      serviceName: "Corte de Precisão & Visagismo",
      durationMinutes: 45,
      professionalId: "rafael-monteiro",
      professionalName: "Rafael Monteiro",
      date: today,
      time: "10:00",
      paymentMethod: "pix",
      paymentMethodLabel: "Pix (5% off)",
      paymentStatus: "paid",
      originalPrice: 95,
      finalPrice: 90.25,
      status: "completed",
      createdAt: now,
    },
    {
      id: "bk-seed-5",
      protocol: "RES-4811",
      clientName: "Daniel Figueiredo",
      clientPhone: "(74) 99930-5518",
      clientNotes: "Barba alinhada mais baixa no pescoço.",
      serviceId: "barba-toalha-quente",
      serviceName: "Barba Tradicional com Toalha Quente",
      durationMinutes: 35,
      professionalId: "lucas-andrade",
      professionalName: "Lucas Andrade",
      date: tomorrow,
      time: "16:30",
      paymentMethod: "pix",
      paymentMethodLabel: "Pix (5% off)",
      paymentStatus: "paid",
      originalPrice: 70,
      finalPrice: 66.5,
      status: "confirmed",
      createdAt: now,
    },
  ];
}

async function readUnlocked(): Promise<BookingRecord[]> {
  try {
    const content = await fs.readFile(BOOKINGS_FILE, "utf-8");
    const parsed = JSON.parse(content) as BookingRecord[];
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    if (BOOKINGS_FILE !== BUNDLED_BOOKINGS_FILE) {
      try {
        const bundled = await fs.readFile(BUNDLED_BOOKINGS_FILE, "utf-8");
        const parsedBundled = JSON.parse(bundled) as BookingRecord[];
        if (Array.isArray(parsedBundled)) {
          await fs.mkdir(WRITABLE_DATA_DIR, { recursive: true });
          await fs.writeFile(BOOKINGS_FILE, bundled, "utf-8");
          return parsedBundled;
        }
      } catch {
        // Fall through to buildSeedBookings
      }
    }
  }

  const seeded = buildSeedBookings();
  await fs.mkdir(WRITABLE_DATA_DIR, { recursive: true });
  await fs.writeFile(BOOKINGS_FILE, JSON.stringify(seeded, null, 2), "utf-8");
  return seeded;
}

async function writeUnlocked(bookings: BookingRecord[]): Promise<void> {
  await fs.mkdir(WRITABLE_DATA_DIR, { recursive: true });
  const tempFile = `${BOOKINGS_FILE}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify(bookings, null, 2), "utf-8");
  await fs.rename(tempFile, BOOKINGS_FILE);
}

export async function readAllBookings(): Promise<BookingRecord[]> {
  return enqueueExclusive(() => readUnlocked());
}

export interface CreateBookingInput {
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  clientNotes?: string;
  serviceId: string;
  professionalId: string;
  date: string;
  time: string;
  paymentMethod: PaymentMethodId;
  createdByAdmin?: boolean;
}

export async function createBookingRecord(
  input: CreateBookingInput
): Promise<{ booking?: BookingRecord; error?: string; statusCode: number }> {
  return enqueueExclusive(async () => {
    const service = SERVICES.find((s) => s.id === input.serviceId);
    if (!service) {
      return { error: "Serviço selecionado não encontrado.", statusCode: 400 };
    }

    const professional = PROFESSIONALS.find(
      (p) => p.id === input.professionalId
    );
    if (!professional) {
      return {
        error: "Profissional selecionado não encontrado.",
        statusCode: 400,
      };
    }

    const paymentConfig = PAYMENT_METHODS.find(
      (m) => m.id === input.paymentMethod
    );
    if (!paymentConfig) {
      return { error: "Forma de pagamento inválida.", statusCode: 400 };
    }

    if (!input.clientName?.trim()) {
      return { error: "Informe seu nome completo.", statusCode: 400 };
    }

    const phoneDigits = (input.clientPhone ?? "").replace(/\D/g, "");
    if (phoneDigits.length < 10 || phoneDigits.length > 13) {
      return {
        error: "Informe um WhatsApp válido com DDD (ex.: 74 99999-0000).",
        statusCode: 400,
      };
    }

    if (
      input.clientEmail?.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.clientEmail.trim())
    ) {
      return {
        error: "Informe um endereço de e-mail válido ou deixe o campo em branco.",
        statusCode: 400,
      };
    }

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(input.date) ||
      !TIME_SLOTS.includes(input.time)
    ) {
      return { error: "Data ou horário selecionado inválido.", statusCode: 400 };
    }

    const bookings = await readUnlocked();

    const conflict = bookings.find(
      (b) =>
        b.status !== "cancelled" &&
        b.professionalId === professional.id &&
        b.date === input.date &&
        b.time === input.time
    );

    if (conflict) {
      return {
        error: `O horário das ${input.time} com ${professional.name} acabou de ser reservado. Escolha outro horário livre.`,
        statusCode: 409,
      };
    }

    const finalPrice = Number(
      (service.price * (1 - paymentConfig.discountRate)).toFixed(2)
    );

    let paymentStatus: PaymentStatus = "pay_on_site";
    if (input.paymentMethod === "pix") {
      paymentStatus = input.createdByAdmin ? "paid" : "awaiting_pix";
    } else if (input.paymentMethod === "credit_card") {
      paymentStatus = "paid";
    }

    const existingProtocols = new Set(bookings.map((b) => b.protocol));
    let protocol = `RES-${Math.floor(4820 + Math.random() * 5000)}`;
    while (existingProtocols.has(protocol)) {
      protocol = `RES-${Math.floor(1000 + Math.random() * 8999)}`;
    }

    const newRecord: BookingRecord = {
      id: `bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      protocol,
      clientName: input.clientName.trim(),
      clientPhone: input.clientPhone.trim(),
      clientEmail: input.clientEmail?.trim() || undefined,
      clientNotes: input.clientNotes?.trim() || undefined,
      serviceId: service.id,
      serviceName: service.name,
      durationMinutes: service.durationMinutes,
      professionalId: professional.id,
      professionalName: professional.name,
      date: input.date,
      time: input.time,
      paymentMethod: paymentConfig.id,
      paymentMethodLabel: paymentConfig.shortLabel,
      paymentStatus,
      originalPrice: service.price,
      finalPrice,
      status: input.createdByAdmin ? "confirmed" : "pending",
      createdAt: new Date().toISOString(),
    };

    const updated = [newRecord, ...bookings];
    await writeUnlocked(updated);

    return { booking: newRecord, statusCode: 201 };
  });
}

export async function updateBookingRecord(
  id: string,
  patch: {
    status?: BookingStatus;
    paymentStatus?: PaymentStatus;
    adminNote?: string;
  }
): Promise<{ booking?: BookingRecord; error?: string; statusCode: number }> {
  return enqueueExclusive(async () => {
    if (patch.status && !VALID_STATUSES.has(patch.status)) {
      return { error: "Status inválido.", statusCode: 400 };
    }
    if (
      patch.paymentStatus &&
      !VALID_PAYMENT_STATUSES.has(patch.paymentStatus)
    ) {
      return { error: "Status de pagamento inválido.", statusCode: 400 };
    }

    const bookings = await readUnlocked();
    const idx = bookings.findIndex((b) => b.id === id);
    if (idx === -1) {
      return {
        error: "Solicitação de agendamento não encontrada.",
        statusCode: 404,
      };
    }

    const current = bookings[idx];
    const nextStatus = patch.status ?? current.status;
    let nextPaymentStatus = patch.paymentStatus ?? current.paymentStatus;

    // Auto-refund paid reservations if cancelled without explicit paymentStatus override
    if (
      nextStatus === "cancelled" &&
      !patch.paymentStatus &&
      current.paymentStatus === "paid"
    ) {
      nextPaymentStatus = "refunded";
    }

    const updatedItem: BookingRecord = {
      ...current,
      status: nextStatus,
      paymentStatus: nextPaymentStatus,
      adminNote:
        patch.adminNote !== undefined ? patch.adminNote : current.adminNote,
    };

    bookings[idx] = updatedItem;
    await writeUnlocked(bookings);
    return { booking: updatedItem, statusCode: 200 };
  });
}
