import { updateBookingRecord } from "@/lib/bookings-store";
import type { BookingStatus, PaymentStatus } from "@/data/studio";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      status?: BookingStatus;
      paymentStatus?: PaymentStatus;
      adminNote?: string;
    };

    const result = await updateBookingRecord(id, body);
    if (result.error || !result.booking) {
      return Response.json(
        { error: result.error ?? "Erro ao atualizar solicitação." },
        { status: result.statusCode }
      );
    }

    return Response.json({ booking: result.booking });
  } catch {
    return Response.json(
      { error: "Erro ao atualizar agendamento." },
      { status: 400 }
    );
  }
}
