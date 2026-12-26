import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/nav/AppShell";
import { PrivacyProvider } from "@/lib/PrivacyContext";

export const metadata: Metadata = {
  title: "Amazon Seller Ops",
  description: "Panel de gestión integral de cuentas Amazon Seller Central",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-slate-950 font-sans text-slate-100 antialiased">
        <PrivacyProvider>
          <AppShell>{children}</AppShell>
        </PrivacyProvider>
      </body>
    </html>
  );
}
