import { connection } from "next/server";
import { getUpcomingDates } from "@/data/studio";
import {
  createBookingRecord,
  readAllBookings,
  type CreateBookingInput,
} from "@/lib/bookings-store";

export async function GET(request: Request) {
  await connection();
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("public");
  const lookup = searchParams.get("lookup")?.trim();
  const statusFilter = searchParams.get("status");
  const dateFilter = searchParams.get("date");
  const professionalFilter = searchParams.get("professionalId");

  const all = await readAllBookings();
  const upcomingDates = getUpcomingDates(7);
  const pendingCount = all.filter((b) => b.status === "pending").length;

  // Lightweight privacy-safe view for public Client Booking Portal
  if (mode === "slots") {
    const occupied = all
      .filter((b) => b.status !== "cancelled")
      .map((b) => ({
        professionalId: b.professionalId,
        date: b.date,
        time: b.time,
      }));

    return Response.json({
      occupied,
      upcomingDates,
      stats: { pendingCount },
    });
  }

  // Scoped customer reservation lookup (exact protocol or full phone digits)
  if (lookup !== undefined && lookup !== null) {
    const norm = lookup.toLowerCase();
    const digits = lookup.replace(/\D/g, "");
    const matches = all
      .filter((b) => {
        if (b.protocol.toLowerCase() === norm) return true;
        const bDigits = b.clientPhone.replace(/\D/g, "");
        if (digits.length >= 10 && bDigits.endsWith(digits.slice(-10))) {
          return true;
        }
        return false;
      })
      .map((b) => ({
        id: b.id,
        protocol: b.protocol,
        clientName: b.clientName,
        serviceName: b.serviceName,
        professionalName: b.professionalName,
        date: b.date,
        time: b.time,
        paymentMethodLabel: b.paymentMethodLabel,
        finalPrice: b.finalPrice,
        status: b.status,
      }));

    return Response.json({ matches });
  }

  const filtered = all.filter((item) => {
    if (statusFilter && statusFilter !== "all" && item.status !== statusFilter) {
      return false;
    }
    if (dateFilter && item.date !== dateFilter) {
      return false;
    }
    if (
      professionalFilter &&
      professionalFilter !== "all" &&
      item.professionalId !== professionalFilter
    ) {
      return false;
    }
    return true;
  });

  const stats = {
    totalCount: all.length,
    pendingCount,
    confirmedCount: all.filter((b) => b.status === "confirmed").length,
    completedCount: all.filter((b) => b.status === "completed").length,
    activeRevenue: all
      .filter((b) => b.status !== "cancelled")
      .reduce((sum, b) => sum + b.finalPrice, 0),
    paidRevenue: all
      .filter((b) => b.status !== "cancelled" && b.paymentStatus === "paid")
      .reduce((sum, b) => sum + b.finalPrice, 0),
  };

  return Response.json({ bookings: filtered, stats, upcomingDates });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CreateBookingInput;
    const result = await createBookingRecord(body);
    if (result.error) {
      return Response.json(
        { error: result.error },
        { status: result.statusCode }
      );
    }
    return Response.json(
      { booking: result.booking },
      { status: result.statusCode }
    );
  } catch {
    return Response.json(
      { error: "Não foi possível processar os dados enviados." },
      { status: 400 }
    );
  }
}
