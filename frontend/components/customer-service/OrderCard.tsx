import type { Detail } from "./api";
import { day, orderStatus, productPage, sellerCentralOrder } from "./format";

const LINK = "font-medium text-slate-100 underline underline-offset-2 hover:text-slate-300";
const money = (amount: number, currency: string) => new Intl.NumberFormat("es-ES", { style: "currency", currency }).format(amount);

export function OrderCard({ detail }: { detail: Detail }) {
  const { conversation, order, product } = detail;
  if (!conversation.orderId) {
    return (
      <p className="text-sm text-slate-300">
        Consulta antes de comprar
        {product && (
          <>
            {" sobre "}
            <a href={productPage(conversation.country, product.asin)} target="_blank" rel="noreferrer" className={LINK}>
              {product.title ?? product.asin}
            </a>
          </>
        )}
        .
      </p>
    );
  }
  const facts = order && [
    ["Estado", orderStatus(order.status)],
    ["Lo envía", order.fulfilledBy === "amazon" ? "Amazon (FBA)" : "Nosotros"],
    ["Comprado", order.purchasedAt ? day(order.purchasedAt) : "—"],
    ["Entrega prevista", order.deliverBy ? day(order.deliverBy) : "—"],
    ["Importe", order.total ? money(order.total.amount, order.total.currency) : "—"],
  ];
  return (
    <div className="space-y-2 text-sm">
      <p>
        <a href={sellerCentralOrder(conversation.country, conversation.orderId)} target="_blank" rel="noreferrer" className={LINK}>
          Pedido {conversation.orderId}
        </a>
      </p>
      {facts ? (
        <>
          <dl className="flex flex-wrap gap-x-6 gap-y-2">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-slate-400">{label}</dt>
                <dd className="font-medium text-slate-100">{value}</dd>
              </div>
            ))}
          </dl>
          <ul className="space-y-1">
            {order.items.map((item) => (
              <li key={`${item.sku}-${item.asin}`} className="line-clamp-2 text-slate-300">
                {item.ordered} × {item.title} <span className="text-slate-400">({item.sku})</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-slate-400">Amazon no ha devuelto los datos del pedido.</p>
      )}
    </div>
  );
}
