import { useEffect, useState } from "react";
import api from "../../services/api";
import OrdersManagementPage from "./OrdersManagementPage";

type ComponentSale = {
  id: string;
  title: string;
  description: string;
  quantity: number;
  amount: number;
  date: string;
};

const day = new Intl.DateTimeFormat("en-PK", {
  timeZone: "Asia/Karachi", day: "numeric", month: "short", year: "numeric",
});
const rupees = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 });

function PaidComponents() {
  const [items, setItems] = useState<ComponentSale[]>([]);
  const [error, setError] = useState(false);
  const [limit, setLimit] = useState(5);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { data } = await api.get<{ items: ComponentSale[] }>("/content/sales/components", {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setItems(data.items);
          setError(false);
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void load();
    const timer = window.setInterval(load, 60000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, []);
  if (!items.length && !error) return null;
  return (
    <section className="mb-5 rounded-2xl border border-gray-200 bg-white p-5 text-gray-900 dark:border-gray-800 dark:bg-gray-900 dark:text-white">
      <h2 className="text-lg font-semibold">Paid component sales</h2>
      <p className="mb-3 text-sm text-gray-500">Biz Daily · Latest product lines by final payment date. Excluded from the marketplace order totals below.</p>
      {error && <p role="status">Could not refresh component sales. Retrying in one minute.</p>}
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {items.slice(0, limit).map(item => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <div><strong>{item.title}</strong><p className="text-xs text-gray-500">{item.description}</p></div>
            <div className="text-right"><strong>Rs {rupees.format(item.amount)}</strong> · Qty {item.quantity}
              <p className="text-xs text-gray-500">{day.format(new Date(item.date))}</p>
            </div>
          </li>
        ))}
      </ul>
      {items.length > 5 && (
        <button type="button" className="mt-2 text-sm font-medium text-brand-500" onClick={() => setLimit(limit === 5 ? items.length : 5)}>
          {limit === 5 ? "Show " + items.length + " product lines" : "Show fewer"}
        </button>
      )}
    </section>
  );
}

export default function CompletedOrders() {
  return (
    <>
      <PaidComponents />
      <OrdersManagementPage
        scope="completed"
        title="Completed Orders"
        description="Review delivered Solar Trade Hub marketplace orders and completed fulfillment history."
      />
    </>
  );
}
