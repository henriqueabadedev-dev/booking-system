import type { Metadata } from "next";
import { AdminDashboard } from "@/components/AdminDashboard";

export const metadata: Metadata = {
  title: "Painel do Administrador — Monteiro Grooming & Estética",
  description:
    "Gestão em tempo real de solicitações de agendamento, aprovação de horários e controle de pagamentos Pix, Cartão e Presencial.",
};

export default function AdminPage() {
  return <AdminDashboard />;
}
