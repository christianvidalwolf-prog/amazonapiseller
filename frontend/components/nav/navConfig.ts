import type { IconName } from "./NavIcon";

export type NavItem = { href: string; label: string; icon: IconName };
export type NavGroup = { id: string; label: string; items: NavItem[] };

export const HOME_ITEM: NavItem = { href: "/", label: "Inicio", icon: "home" };

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "results",
    label: "Resultados",
    items: [
      { href: "/dashboard/sales", label: "Ventas", icon: "chart" },
      { href: "/dashboard/catalogo", label: "Inteligencia de producto", icon: "chart" },
      { href: "/dashboard/finance", label: "Finanzas", icon: "coins" },
    ],
  },
  {
    id: "customers",
    label: "Clientes",
    items: [{ href: "/dashboard/customer-service", label: "Atención al cliente", icon: "chat" }],
  },
  {
    id: "marketing",
    label: "Marketing",
    items: [
      { href: "/dashboard/advertising", label: "Publicidad", icon: "megaphone" },
      { href: "/dashboard/search-funnel", label: "Funnels de Búsqueda", icon: "funnel" },
    ],
  },
  {
    id: "catalog",
    label: "Catálogo",
    items: [
      { href: "/dashboard/stock-central", label: "Stock y precios", icon: "box" },
      { href: "/dashboard/pricing", label: "Precios", icon: "tag" },
      { href: "/dashboard/bsr", label: "BSR", icon: "trending" },
      { href: "/dashboard/listing-quality", label: "Calidad listings", icon: "badge" },
    ],
  },
  {
    id: "logistics",
    label: "Logística FBA",
    items: [
      { href: "/dashboard/inventory", label: "Inventario", icon: "box" },
      { href: "/dashboard/replenishment", label: "Reposición", icon: "refill" },
      { href: "/dashboard/fba-shipments", label: "Envíos FBA", icon: "truck" },
      { href: "/dashboard/reimbursements", label: "Reclamaciones FBA", icon: "receipt" },
    ],
  },
  {
    id: "account",
    label: "Cuenta",
    items: [
      { href: "/dashboard/account-health", label: "Salud Cuenta", icon: "heart" },
      { href: "/dashboard/sync", label: "Auto-Sync", icon: "sync" },
    ],
  },
];

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}

export function activeGroupId(pathname: string): string | undefined {
  return NAV_GROUPS.find((group) => group.items.some((item) => isActivePath(pathname, item.href)))?.id;
}
