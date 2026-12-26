"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NavIcon } from "./NavIcon";
import { activeGroupId } from "./navConfig";
import { SidebarContent } from "./SidebarContent";

const COMPACT_KEY = "nav_compact";
const CLOSED_GROUPS_KEY = "nav_closed_groups";

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: the menu still works, it just forgets its state.
  }
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [compact, setCompact] = useState(false);
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
  const drawerRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    setCompact(readStorage<unknown>(COMPACT_KEY, false) === true);
    const saved = readStorage<unknown>(CLOSED_GROUPS_KEY, []);
    setClosedGroups(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : []);
  }, []);

  // Navigating closes the mobile drawer and always reveals the section you land on.
  useEffect(() => {
    drawerRef.current?.close();
    const current = activeGroupId(pathname);
    setClosedGroups((groups) => groups.filter((id) => id !== current));
  }, [pathname]);

  if (pathname === "/login") return <>{children}</>;

  const toggleCompact = () => {
    writeStorage(COMPACT_KEY, !compact);
    setCompact(!compact);
  };

  const toggleGroup = (id: string) => {
    const next = closedGroups.includes(id) ? closedGroups.filter((group) => group !== id) : [...closedGroups, id];
    writeStorage(CLOSED_GROUPS_KEY, next);
    setClosedGroups(next);
  };

  const shared = { pathname, closedGroups, onToggleGroup: toggleGroup };

  return (
    <div className="lg:flex">
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-800 bg-slate-900 lg:flex ${compact ? "w-16" : "w-60"}`}
      >
        <SidebarContent
          {...shared}
          compact={compact}
          action={{ label: compact ? "Desplegar menú" : "Plegar menú", icon: "panel", onClick: toggleCompact }}
        />
      </aside>

      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-slate-800 bg-slate-900 px-3 lg:hidden">
        <button
          type="button"
          onClick={() => drawerRef.current?.showModal()}
          aria-label="Abrir menú"
          className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-100 hover:bg-slate-800"
        >
          <NavIcon name="menu" className="h-5 w-5" />
        </button>
        <span className="font-extrabold tracking-tight text-slate-50">Amazon Seller Ops</span>
      </header>

      <dialog
        ref={drawerRef}
        aria-label="Menú"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") event.currentTarget.close();
        }}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] border-r border-slate-800 bg-slate-900 p-0 text-slate-100 backdrop:bg-black/50 lg:hidden"
      >
        <div className="flex h-full flex-col">
          <SidebarContent
            {...shared}
            compact={false}
            action={{ label: "Cerrar menú", icon: "close", onClick: () => drawerRef.current?.close() }}
          />
        </div>
      </dialog>

      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
