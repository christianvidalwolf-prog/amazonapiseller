"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { usePrivacy } from "@/lib/PrivacyContext";
import { AccessGate } from "./AccessGate";
import { call, type ReadyStatus } from "./api";
import { Button, Notice } from "./ui";

interface PageFrameProps {
  title: string;
  /** Link shown next to the user's name, administrators only. */
  link: { href: string; label: string };
  children: (status: ReadyStatus, reload: () => Promise<void>) => ReactNode;
}

export function PageFrame({ title, link, children }: PageFrameProps) {
  const { isPrivacyMode } = usePrivacy();
  return (
    <main className="mx-auto max-w-[1500px] space-y-4 p-4 sm:p-6">
      {isPrivacyMode ? (
        <>
          <h1 className="text-2xl font-bold text-slate-50">{title}</h1>
          <Notice>Los mensajes de clientes están ocultos mientras el Modo Privacidad esté activo.</Notice>
        </>
      ) : (
        <AccessGate>
          {(status, reload) => (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-bold text-slate-50">{title}</h1>
                <div className="flex flex-wrap items-center gap-3 text-sm text-slate-300">
                  <span>{status.user.displayName}</span>
                  {status.user.role === "admin" && (
                    <Link href={link.href} className="font-medium underline underline-offset-2">
                      {link.label}
                    </Link>
                  )}
                  <Button onClick={() => void call("/customer-service/logout", "POST").finally(() => window.location.reload())}>Salir</Button>
                </div>
              </div>
              {children(status, reload)}
            </>
          )}
        </AccessGate>
      )}
    </main>
  );
}
