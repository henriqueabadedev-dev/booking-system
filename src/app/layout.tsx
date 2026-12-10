import type { Metadata, Viewport } from "next";
import {
  Fraunces,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
} from "next/font/google";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#131519",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "Monteiro Grooming & Estética — Sistema de Agendamento Cliente & Admin",
  description:
    "Sistema completo de agendamento online com escolha de serviço, especialista, horário em tempo real, pagamento Pix/Cartão/Local e painel administrativo integrado.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${fraunces.variable} ${jakarta.variable} ${jetbrainsMono.variable} motion-safe:scroll-smooth antialiased`}
    >
      <body className="min-h-screen flex flex-col selection:bg-[var(--bk-emerald)] selection:text-white">
        <a
          href="#conteudo-principal"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[120] focus:bg-[var(--bk-dark)] focus:text-white focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:rounded-[var(--bk-radius)]"
        >
          Pular para o conteúdo principal
        </a>
        {children}
      </body>
    </html>
  );
}
