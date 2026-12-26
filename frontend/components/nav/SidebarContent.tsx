"use client";

import Image from "next/image";
import Link from "next/link";
import { useId } from "react";
import logo from "@/assets/logo-rocking-gifts.png";
import { usePrivacy } from "@/lib/PrivacyContext";
import { NavIcon } from "./NavIcon";
import { HOME_ITEM, isActivePath, NAV_GROUPS, type NavItem } from "./navConfig";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-100";

type SidebarContentProps = {
  pathname: string;
  /** Icon-only rail. */
  compact: boolean;
  closedGroups: readonly string[];
  onToggleGroup: (id: string) => void;
  /** Button at the top right: collapse on desktop, close on mobile. */
  action: { label: string; icon: "panel" | "close"; onClick: () => void };
};

function SidebarLink({ item, pathname, compact }: { item: NavItem; pathname: string; compact: boolean }) {
  const active = isActivePath(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      aria-label={compact ? item.label : undefined}
      title={compact ? item.label : undefined}
      className={`flex h-9 items-center gap-2.5 rounded-lg text-[13px] font-medium transition-colors ${FOCUS} ${
        compact ? "justify-center" : "px-2.5"
      } ${active ? "bg-slate-50 text-slate-900" : "text-slate-200 hover:bg-slate-800"}`}
    >
      <NavIcon name={item.icon} />
      {!compact && <span className="truncate">{item.label}</span>}
    </Link>
  );
}

function PrivacyRow({ compact }: { compact: boolean }) {
  const { isPrivacyMode, togglePrivacyMode } = usePrivacy();
  return (
    <button
      type="button"
      onClick={togglePrivacyMode}
      aria-pressed={isPrivacyMode}
      aria-label="Modo Privacidad"
      title="Oculta empresa, productos, SKU y ASIN para enseñar la app sin datos reales"
      className={`flex h-8 w-full items-center gap-2 rounded-lg text-xs font-medium transition-colors ${FOCUS} ${
        compact ? "justify-center" : "px-2.5"
      } ${isPrivacyMode ? "bg-purple-950 text-purple-300" : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"}`}
    >
      <NavIcon name={isPrivacyMode ? "eyeOff" : "eye"} />
      {!compact && <span>{isPrivacyMode ? "Modo Privacidad activo" : "Modo Privacidad"}</span>}
    </button>
  );
}

export function SidebarContent({ pathname, compact, closedGroups, onToggleGroup, action }: SidebarContentProps) {
  const { isPrivacyMode, maskCompanyName } = usePrivacy();
  const baseId = useId(); // the menu is rendered twice (sidebar and mobile drawer)

  return (
    <>
      <div className={`border-b border-slate-800 pb-3 pt-4 ${compact ? "px-2" : "px-3"}`}>
        <div className={`flex ${compact ? "flex-col items-center gap-2" : "items-start justify-between pl-2.5"}`}>
          {/* The logo names the company, so Privacy Mode swaps it for the plain app name. */}
          {isPrivacyMode ? (
            !compact && (
              <Link href="/" className={`rounded text-xl font-extrabold leading-[1.05] tracking-tight text-slate-50 ${FOCUS}`}>
                Amazon
                <br />
                Seller Ops
              </Link>
            )
          ) : (
            <Link href="/" className={`rounded-full ${FOCUS}`}>
              <Image src={logo} alt="Rocking Gifts by Vidal Regals" priority className={compact ? "h-11 w-11" : "h-32 w-32"} />
            </Link>
          )}
          <button
            type="button"
            onClick={action.onClick}
            aria-label={action.label}
            title={action.label}
            className={`flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 ${FOCUS}`}
          >
            <NavIcon name={action.icon} />
          </button>
        </div>
        {!compact && (
          <p className="mb-2 mt-2 px-2.5 text-xs font-semibold text-slate-400">
            {isPrivacyMode ? maskCompanyName("ROCKING GIFTS") : "Amazon Seller Ops"}
          </p>
        )}
        <PrivacyRow compact={compact} />
      </div>

      <nav aria-label="Principal" className={`flex-1 overflow-y-auto py-3 ${compact ? "px-2" : "px-3"}`}>
        <SidebarLink item={HOME_ITEM} pathname={pathname} compact={compact} />
        {NAV_GROUPS.map((group) => {
          const open = compact || !closedGroups.includes(group.id);
          return (
            <div key={group.id} className={compact ? "mt-2 border-t border-slate-800 pt-2" : "mt-3"}>
              {!compact && (
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`${baseId}-${group.id}`}
                  onClick={() => onToggleGroup(group.id)}
                  className={`flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 transition-colors hover:text-slate-100 ${FOCUS}`}
                >
                  {group.label}
                  <NavIcon name="chevron" className={`h-3.5 w-3.5 transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`} />
                </button>
              )}
              <ul id={`${baseId}-${group.id}`} hidden={!open} className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.href}>
                    <SidebarLink item={item} pathname={pathname} compact={compact} />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
    </>
  );
}
