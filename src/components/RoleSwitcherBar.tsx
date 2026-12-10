"use client";

import Link from "next/link";
import { CalendarCheck2, ShieldAlert, UserCheck } from "lucide-react";

export interface RoleSwitcherBarProps {
  currentRole: "client" | "admin";
  pendingCount: number;
}

export function RoleSwitcherBar({
  currentRole,
  pendingCount,
}: RoleSwitcherBarProps) {
  return (
    <div className="bg-[var(--bk-dark)] text-white border-b border-white/10 text-xs">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-8 h-11 flex items-center justify-between gap-3">
        <div className="hidden sm:flex items-center gap-2 text-white/70 truncate">
          <span className="inline-block w-2 h-2 rounded-full bg-[#22C55E]" aria-hidden="true" />
          <span>
            Demonstração interativa em tempo real: agende como cliente e aprove
            no painel admin
          </span>
        </div>

        <nav
          aria-label="Alternar entre visão do cliente e painel administrativo"
          className="flex items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-end"
        >
          <Link
            href="/"
            data-testid="switch-to-client"
            aria-current={currentRole === "client" ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-[4px] font-medium transition-colors duration-150 ${
              currentRole === "client"
                ? "bg-white text-[var(--bk-dark)]"
                : "text-white/75 hover:text-white hover:bg-white/10"
            }`}
          >
            <CalendarCheck2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Área do Cliente</span>
          </Link>

          <Link
            href="/admin"
            data-testid="switch-to-admin"
            aria-current={currentRole === "admin" ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-[4px] font-medium transition-colors duration-150 ${
              currentRole === "admin"
                ? "bg-white text-[var(--bk-dark)]"
                : "text-white/80 hover:text-white hover:bg-white/10"
            }`}
          >
            {pendingCount > 0 ? (
              <ShieldAlert
                className={`h-3.5 w-3.5 shrink-0 ${
                  currentRole === "admin"
                    ? "text-[var(--bk-amber)]"
                    : "text-[#FBBF24]"
                }`}
                aria-hidden="true"
              />
            ) : (
              <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>Painel Admin</span>
            <span
              data-testid="admin-pending-badge"
              className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-semibold tabular-nums ${
                pendingCount > 0
                  ? "bg-[#F59E0B] text-[var(--bk-dark)]"
                  : "bg-white/20 text-white"
              }`}
            >
              {pendingCount}
              <span className="sr-only"> solicitações pendentes</span>
            </span>
          </Link>
        </nav>
      </div>
    </div>
  );
}
