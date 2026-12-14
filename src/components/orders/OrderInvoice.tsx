import { formatINR } from "@/lib/roles";
import { ORDER_STATUS_LABELS, type OrderItemRow, type OrderRow } from "@/lib/orders";

/**
 * Print-only invoice. Hidden on screen; shown by @media print rules in styles.css
 * (everything else on the page is hidden while printing).
 */
export function OrderInvoice({ order, items }: { order: OrderRow; items: OrderItemRow[] }) {
  const address = (order.address_snapshot ?? {}) as Record<string, string | null>;
  const issuedAt = new Date().toLocaleString("en-IN");

  return (
    <div id="order-invoice" className="hidden print:block">
      <div className="mx-auto max-w-2xl p-8 text-sm text-black">
        <header className="flex items-start justify-between border-b border-gray-300 pb-4">
          <div>
            <h1 className="text-2xl font-bold">LaundryConnect</h1>
            <p className="text-gray-600">Order invoice / receipt</p>
          </div>
          <div className="text-right">
            <p className="text-lg font-semibold">{order.order_number}</p>
            <p className="text-gray-600">Issued {issuedAt}</p>
            <p className="text-gray-600">Status: {ORDER_STATUS_LABELS[order.status]}</p>
          </div>
        </header>

        <section className="mt-6 grid grid-cols-2 gap-6">
          <div>
            <h2 className="font-semibold">Vendor</h2>
            <p className="text-gray-700">{order.vendors?.business_name}</p>
          </div>
          <div>
            <h2 className="font-semibold">Pickup address</h2>
            <p className="text-gray-700">
              {address["label"] ? `${address["label"]} — ` : ""}
              {address["line1"]}
              {address["line2"] ? `, ${address["line2"]}` : ""}, {address["city"]}{" "}
              {address["pincode"]}
            </p>
          </div>
        </section>

        <section className="mt-6">
          <h2 className="font-semibold">Schedule</h2>
          <p className="text-gray-700">
            Pickup {order.pickup_date} · {order.pickup_slot}
            {order.delivery_date ? ` · Delivery by ${order.delivery_date}` : ""}
            {order.is_express ? " · Express" : ""}
          </p>
        </section>

        <table className="mt-6 w-full border-collapse">
          <thead>
            <tr className="border-b border-gray-300 text-left">
              <th className="py-2">Item</th>
              <th className="py-2">Service</th>
              <th className="py-2 text-right">Qty</th>
              <th className="py-2 text-right">Unit price</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-b border-gray-200">
                <td className="py-2">{i.item_name}</td>
                <td className="py-2">{i.service_name}</td>
                <td className="py-2 text-right">{i.quantity}</td>
                <td className="py-2 text-right">{formatINR(Number(i.unit_price))}</td>
                <td className="py-2 text-right">{formatINR(Number(i.line_total))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="mt-4 ml-auto w-64">
          <div className="flex justify-between py-1 text-gray-700">
            <span>Items</span>
            <span>{formatINR(Number(order.items_total))}</span>
          </div>
          <div className="flex justify-between py-1 text-gray-700">
            <span>Pickup</span>
            <span>{formatINR(Number(order.pickup_fee))}</span>
          </div>
          <div className="flex justify-between py-1 text-gray-700">
            <span>Delivery</span>
            <span>{formatINR(Number(order.delivery_fee))}</span>
          </div>
          {Number(order.express_fee) > 0 ? (
            <div className="flex justify-between py-1 text-gray-700">
              <span>Express</span>
              <span>{formatINR(Number(order.express_fee))}</span>
            </div>
          ) : null}
          {Number(order.discount_amount) > 0 ? (
            <div className="flex justify-between py-1 text-gray-700">
              <span>Coupon discount</span>
              <span>−{formatINR(Number(order.discount_amount))}</span>
            </div>
          ) : null}
          <div className="mt-2 flex justify-between border-t border-gray-300 pt-2 text-base font-bold">
            <span>Total</span>
            <span>{formatINR(Number(order.total_amount))}</span>
          </div>
        </section>

        <footer className="mt-10 border-t border-gray-300 pt-4 text-xs text-gray-500">
          Payment: {order.payment_method === "COD" ? "Cash on delivery" : "Online payment"} ·{" "}
          {order.payment_status}. Thank you for using LaundryConnect.
        </footer>
      </div>
    </div>
  );
}
