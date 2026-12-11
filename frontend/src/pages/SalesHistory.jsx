import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/client";
import { useApi } from "../api/useApi";
import DataTable from "../components/DataTable";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import ErrorMessage from "../components/ErrorMessage";
import PermissionGate from "../components/PermissionGate";

const PAGE_SIZE = 10;

const money = (value) =>
  `GHS ${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const localDateKey = (value) => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
};

function isWithinRange(value, filter) {
  if (filter === "ALL") return true;
  const date = new Date(value);
  const now = new Date();
  if (filter === "TODAY") return localDateKey(date) === localDateKey(now);
  if (filter === "YESTERDAY") {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    return localDateKey(date) === localDateKey(yesterday);
  }
  if (filter === "THIS_MONTH") {
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth()
    );
  }
  return true;
}

function SalesMetric({ label, value, note, icon, accent = false }) {
  return (
    <div className="card flex min-h-[104px] items-start justify-between p-4">
      <div className="min-w-0">
        <p className="text-xs font-medium text-gray-500">{label}</p>
        <p className="mt-2 truncate text-xl font-bold text-gray-950">{value}</p>
        <p className="mt-1 truncate text-[11px] text-gray-400">{note}</p>
      </div>
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm ${
          accent ? "bg-lime-100 text-lime-700" : "bg-gray-100 text-gray-500"
        }`}
      >
        {icon}
      </span>
    </div>
  );
}

function SettlementMetric({ totals }) {
  const channels = [
    { key: "CASH", label: "Cash", color: "bg-lime-400" },
    { key: "MOBILE_MONEY", label: "Mobile Money", color: "bg-purple-400" },
    { key: "CARD", label: "Card", color: "bg-blue-400" },
    { key: "OTHER", label: "Credit & transfer", color: "bg-amber-400" },
  ];
  const total = Object.values(totals).reduce((sum, amount) => sum + amount, 0);

  return (
    <div className="card min-h-[104px] p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-gray-500">Settlement Channels</p>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-sm text-purple-600">
          ▤
        </span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
        {channels.map((channel) => {
          const amount =
            channel.key === "OTHER"
              ? (totals.CREDIT || 0) + (totals.BANK_TRANSFER || 0)
              : totals[channel.key] || 0;
          const share = total ? (amount / total) * 100 : 0;
          return (
            <div
              key={channel.key}
              className="flex min-w-0 items-center gap-1.5 text-[9px]"
              title={`${channel.label}: ${money(amount)} (${Math.round(share)}%)`}
            >
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${channel.color}`} />
              <span className="truncate text-gray-500">{channel.label}</span>
              <span className="ml-auto shrink-0 font-semibold text-gray-800">
                {money(amount)}
              </span>
            </div>
          );
        })}
      </div>
      <div
        className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-gray-100"
        aria-label="Settlement channel distribution"
      >
        {channels.map((channel) => {
          const amount =
            channel.key === "OTHER"
              ? (totals.CREDIT || 0) + (totals.BANK_TRANSFER || 0)
              : totals[channel.key] || 0;
          const share = total ? (amount / total) * 100 : 0;
          return (
            <span
              key={channel.key}
              className={`h-full ${channel.color}`}
              style={{ width: `${share}%` }}
            />
          );
        })}
      </div>
    </div>
  );
}

function csvEscape(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export default function SalesHistory() {
  const {
    data,
    loading,
    error: loadError,
    refetch,
  } = useApi("/sales");
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [cashierFilter, setCashierFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  const sales = data?.data || [];
  const todaySales = useMemo(
    () =>
      sales.filter((sale) =>
        isWithinRange(sale.saleDate || sale.createdAt, "TODAY"),
      ),
    [sales],
  );
  const activeTodaySales = todaySales.filter(
    (sale) => !["REVERSED", "CANCELLED"].includes(sale.status),
  );
  const todayRevenue = activeTodaySales.reduce(
    (sum, sale) => sum + Number(sale.total || 0),
    0,
  );
  const averageBasket = activeTodaySales.length
    ? todayRevenue / activeTodaySales.length
    : 0;
  const settlementTotals = activeTodaySales.reduce((totals, sale) => {
    (sale.payments || []).forEach((payment) => {
      totals[payment.method] =
        (totals[payment.method] || 0) + Number(payment.amount || 0);
    });
    return totals;
  }, {});
  const cashiers = Array.from(
    new Map(
      sales
        .filter((sale) => sale.salesPerson?.id)
        .map((sale) => [sale.salesPerson.id, sale.salesPerson.fullName]),
    ),
  );

  const filteredSales = sales.filter((sale) => {
    const term = query.trim().toLowerCase();
    const matchesSearch =
      !term ||
      [
        sale.invoiceNumber,
        sale.customer?.name,
        sale.salesPerson?.fullName,
        sale.branch?.name,
        sale.warehouse?.name,
        ...(sale.items || []).flatMap((item) => [
          item.product?.name,
          item.product?.sku,
        ]),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    const matchesPayment =
      !paymentFilter || sale.paymentStatus === paymentFilter;
    const matchesStatus = !statusFilter || sale.status === statusFilter;
    const matchesCashier =
      !cashierFilter || sale.salesPerson?.id === cashierFilter;
    const matchesDate = isWithinRange(
      sale.saleDate || sale.createdAt,
      dateFilter,
    );
    return (
      matchesSearch &&
      matchesPayment &&
      matchesStatus &&
      matchesCashier &&
      matchesDate
    );
  });

  const pageCount = Math.max(1, Math.ceil(filteredSales.length / PAGE_SIZE));
  const pageSales = filteredSales.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  const setFilter = (callback) => {
    callback();
    setPage(1);
  };

  const resetFilters = () => {
    setQuery("");
    setPaymentFilter("");
    setStatusFilter("");
    setCashierFilter("");
    setDateFilter("ALL");
    setPage(1);
  };

  const reverse = async (sale) => {
    if (
      !window.confirm(
        `Reverse sale ${sale.invoiceNumber}? This restores stock and marks it REVERSED.`,
      )
    ) {
      return;
    }
    setError(null);
    try {
      await api.post(`/sales/${sale.id}/reverse`);
      setDetail(null);
      refetch();
    } catch (requestError) {
      setError(requestError);
    }
  };

  const exportCsv = () => {
    const headers = [
      "Invoice",
      "Date",
      "Customer",
      "Cashier",
      "Branch",
      "Warehouse",
      "Items",
      "Total",
      "Paid",
      "Balance",
      "Payment Status",
      "Sale Status",
      "Payment Methods",
    ];
    const records = filteredSales.map((sale) => [
      sale.invoiceNumber,
      sale.saleDate || sale.createdAt,
      sale.customer?.name || "Walk-in",
      sale.salesPerson?.fullName,
      sale.branch?.name,
      sale.warehouse?.name,
      (sale.items || []).length,
      sale.total,
      sale.amountPaid,
      sale.balance,
      sale.paymentStatus,
      sale.status,
      (sale.payments || []).map((payment) => payment.method).join("; "),
    ]);
    const csv = [headers, ...records]
      .map((record) => record.map(csvEscape).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "sales-history.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-lg text-lime-300 shadow-sm">
            ↗
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
                Sales History
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-lime-200 bg-lime-50 px-2.5 py-1 text-[10px] font-semibold text-lime-800">
                <span className="h-1.5 w-1.5 rounded-full bg-lime-500" />
                POS Sales
              </span>
            </div>
            <p className="mt-1 text-xs text-gray-500 sm:text-sm">
              Review invoices, payments and completed sales.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 overflow-hidden rounded-full border border-gray-200 bg-white shadow-sm sm:w-72">
            <span
              className="flex w-10 shrink-0 items-center justify-center border-r border-gray-200 bg-gray-50 text-sm text-gray-500"
              aria-hidden="true"
            >
              ⌕
            </span>
            <input
              className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-xs text-gray-900 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-brand-500"
              placeholder="Search invoice, SKU, customer..."
              aria-label="Search sales history"
              value={query}
              onChange={(event) =>
                setFilter(() => setQuery(event.target.value))
              }
            />
          </div>
          <Link
            to="/pos"
            className="inline-flex items-center gap-1.5 rounded-full bg-gray-950 px-4 py-2 text-xs font-semibold text-white transition hover:bg-gray-800"
          >
            <span className="text-lime-300">+</span> New POS Sale
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <SalesMetric
          label="Today's Total Revenue"
          value={loading ? "—" : money(todayRevenue)}
          note={`${activeTodaySales.length} sale${activeTodaySales.length === 1 ? "" : "s"} today`}
          icon="◈"
          accent
        />
        <SalesMetric
          label="Invoices & Receipts"
          value={loading ? "—" : `${todaySales.length} today`}
          note={`${todaySales.filter((sale) => sale.paymentStatus === "PAID").length} fully paid`}
          icon="▤"
        />
        <SalesMetric
          label="Average Basket Value"
          value={loading ? "—" : money(averageBasket)}
          note="Average per non-reversed sale today"
          icon="▣"
          accent
        />
        <SettlementMetric totals={settlementTotals} />
      </div>

      <section className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(190px,1.4fr)_repeat(3,minmax(130px,1fr))_auto]">
          <select
            className="input"
            value={dateFilter}
            aria-label="Filter sales by date"
            onChange={(event) =>
              setFilter(() => setDateFilter(event.target.value))
            }
          >
            <option value="ALL">All dates</option>
            <option value="TODAY">Today</option>
            <option value="YESTERDAY">Yesterday</option>
            <option value="THIS_MONTH">This month</option>
          </select>
          <select
            className="input"
            value={paymentFilter}
            aria-label="Filter sales by payment status"
            onChange={(event) =>
              setFilter(() => setPaymentFilter(event.target.value))
            }
          >
            <option value="">All payment statuses</option>
            <option value="PAID">Paid</option>
            <option value="PARTIALLY_PAID">Partially paid</option>
            <option value="UNPAID">Unpaid</option>
            <option value="OVERPAID">Overpaid</option>
          </select>
          <select
            className="input"
            value={statusFilter}
            aria-label="Filter sales by status"
            onChange={(event) =>
              setFilter(() => setStatusFilter(event.target.value))
            }
          >
            <option value="">All sale statuses</option>
            <option value="COMPLETED">Completed</option>
            <option value="PARTIALLY_PAID">Partially paid</option>
            <option value="PAID">Paid</option>
            <option value="REVERSED">Reversed</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="DRAFT">Draft</option>
          </select>
          <select
            className="input"
            value={cashierFilter}
            aria-label="Filter sales by cashier"
            onChange={(event) =>
              setFilter(() => setCashierFilter(event.target.value))
            }
          >
            <option value="">All cashiers</option>
            {cashiers.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <div className="flex gap-2 sm:col-span-2 xl:col-span-1">
            <button
              type="button"
              className="inline-flex flex-1 items-center justify-center rounded-full border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 xl:flex-none"
              onClick={exportCsv}
            >
              ↓ Export CSV
            </button>
            <button
              type="button"
              className="rounded-full px-3 py-2 text-xs font-medium text-gray-500 hover:bg-gray-100 hover:text-gray-900"
              onClick={resetFilters}
            >
              Reset
            </button>
          </div>
        </div>
      </section>

      <ErrorMessage error={error} />

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">
              Sales history could not be loaded.
            </p>
            <button
              type="button"
              className="text-sm font-semibold text-gray-700 underline"
              onClick={refetch}
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <div className="p-10 text-center text-sm text-gray-400">
            Loading sales history...
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-gray-100 px-4 py-2 text-[11px] text-gray-500">
              <span>
                Showing{" "}
                {filteredSales.length ? (page - 1) * PAGE_SIZE + 1 : 0}–
                {Math.min(page * PAGE_SIZE, filteredSales.length)} of{" "}
                {filteredSales.length} transactions
              </span>
              <span>{money(filteredSales.reduce((sum, sale) => sum + Number(sale.total || 0), 0))} total value</span>
            </div>
            {pageSales.length ? (
              <div className="overflow-x-auto">
                <table className="table min-w-[980px]">
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>Date &amp; Time</th>
                      <th>Customer</th>
                      <th>Sold By (Cashier)</th>
                      <th>Items</th>
                      <th>Total (GHS)</th>
                      <th>Payment</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageSales.map((sale) => (
                      <tr
                        key={sale.id}
                        className="cursor-pointer"
                        onClick={() => setDetail(sale)}
                      >
                        <td>
                          <span className="rounded-md bg-gray-100 px-2 py-1 font-mono text-[10px] font-semibold text-gray-700">
                            {sale.invoiceNumber}
                          </span>
                        </td>
                        <td>
                          <span className="block text-xs font-semibold text-gray-800">
                            {new Date(
                              sale.saleDate || sale.createdAt,
                            ).toLocaleDateString()}
                          </span>
                          <span className="mt-0.5 block text-[10px] text-gray-400">
                            {new Date(
                              sale.saleDate || sale.createdAt,
                            ).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </td>
                        <td>
                          <span className="flex items-center gap-2">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-lime-100 text-[9px] font-bold text-lime-800">
                              {sale.customer?.name
                                ? sale.customer.name
                                    .split(/\s+/)
                                    .slice(0, 2)
                                    .map((part) => part[0] || "")
                                    .join("")
                                    .toUpperCase()
                                : "WK"}
                            </span>
                            <span>
                              <span className="block max-w-36 truncate text-xs font-semibold text-gray-800">
                                {sale.customer?.name || "Walk-in"}
                              </span>
                              <span className="mt-0.5 block max-w-36 truncate text-[10px] text-gray-400">
                                {sale.customer?.phone || "POS customer"}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td className="text-xs text-gray-700">
                          <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-lime-500" />
                          {sale.salesPerson?.fullName || "—"}
                        </td>
                        <td>
                          <span className="rounded-md bg-gray-100 px-2 py-1 text-[10px] font-semibold text-gray-600">
                            {(sale.items || []).length}{" "}
                            {(sale.items || []).length === 1 ? "item" : "items"}
                          </span>
                        </td>
                        <td className="font-mono text-xs font-bold text-gray-900">
                          {money(sale.total)}
                        </td>
                        <td>
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge status={sale.paymentStatus} />
                            {(sale.payments || []).length > 0 && (
                              <span className="text-[9px] text-gray-400">
                                {[...new Set(sale.payments.map((payment) => payment.method))]
                                  .map((method) => method.replace(/_/g, " "))
                                  .join(", ")}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <StatusBadge status={sale.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex min-h-52 flex-col items-center justify-center px-6 py-8 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-lg text-gray-500">
                  ↗
                </span>
                <h2 className="mt-3 text-sm font-semibold text-gray-900">
                  No sales found
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Try adjusting your search or filters.
                </p>
              </div>
            )}
            {filteredSales.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-[11px] text-gray-500">
                <span>
                  Page {page} of {pageCount}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="rounded-md border border-gray-200 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={page === 1}
                    onClick={() => setPage((current) => current - 1)}
                  >
                    Previous
                  </button>
                  {Array.from({ length: pageCount }, (_, index) => index + 1)
                    .slice(Math.max(0, page - 2), page + 2)
                    .map((pageNumber) => (
                      <button
                        type="button"
                        key={pageNumber}
                        aria-current={pageNumber === page ? "page" : undefined}
                        className={`min-w-8 rounded-md border px-2 py-1.5 ${
                          pageNumber === page
                            ? "border-gray-950 bg-gray-950 text-white"
                            : "border-gray-200 hover:bg-gray-50"
                        }`}
                        onClick={() => setPage(pageNumber)}
                      >
                        {pageNumber}
                      </button>
                    ))}
                  <button
                    type="button"
                    className="rounded-md border border-gray-200 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={page === pageCount}
                    onClick={() => setPage((current) => current + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-[11px] text-gray-500 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-lime-400 align-middle" />
          Sales are recorded with their inventory and payment transactions
        </span>
        <Link
          to="/pos"
          className="font-semibold text-gray-700 hover:text-gray-950"
        >
          Return to POS →
        </Link>
      </div>

      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={`Invoice ${detail?.invoiceNumber || ""}`}
        wide
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={detail.status} />
              <StatusBadge status={detail.paymentStatus} />
              <span className="ml-auto text-sm font-semibold text-gray-800">
                {money(detail.total)}
              </span>
            </div>
            <div className="grid gap-3 rounded-lg bg-gray-50 p-3 text-xs sm:grid-cols-3">
              <div>
                <span className="block text-gray-400">Customer</span>
                <span className="mt-1 block font-medium text-gray-800">
                  {detail.customer?.name || "Walk-in"}
                </span>
              </div>
              <div>
                <span className="block text-gray-400">Sold by</span>
                <span className="mt-1 block font-medium text-gray-800">
                  {detail.salesPerson?.fullName || "—"}
                </span>
              </div>
              <div>
                <span className="block text-gray-400">Date</span>
                <span className="mt-1 block font-medium text-gray-800">
                  {new Date(
                    detail.saleDate || detail.createdAt,
                  ).toLocaleString()}
                </span>
              </div>
            </div>
            <DataTable
              rows={detail.items || []}
              columns={[
                {
                  key: "product",
                  header: "Product",
                  render: (item) => item.product?.name,
                },
                { key: "quantity", header: "Qty" },
                {
                  key: "unitPrice",
                  header: "Unit Price",
                  render: (item) => money(item.unitPrice),
                },
                {
                  key: "discount",
                  header: "Discount",
                  render: (item) => money(item.discount),
                },
                {
                  key: "lineTotal",
                  header: "Line Total",
                  render: (item) => money(item.lineTotal),
                },
              ]}
            />
            {(detail.payments || []).length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-gray-800">
                  Payments
                </h3>
                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="table min-w-[400px]">
                    <thead>
                      <tr>
                        <th>Method</th>
                        <th>Reference</th>
                        <th>Date</th>
                        <th className="text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.payments.map((payment) => (
                        <tr key={payment.id}>
                          <td className="text-xs">
                            {payment.method?.replace(/_/g, " ")}
                          </td>
                          <td className="font-mono text-[10px] text-gray-500">
                            {payment.reference || "—"}
                          </td>
                          <td className="text-xs text-gray-500">
                            {new Date(payment.paidAt).toLocaleString()}
                          </td>
                          <td className="text-right text-xs font-semibold">
                            {money(payment.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            <div className="space-y-1 border-t pt-3 text-right text-sm">
              <div>Subtotal: {money(detail.subtotal)}</div>
              <div>Discount: {money(detail.discount)}</div>
              <div>Tax: {money(detail.tax)}</div>
              <div className="font-semibold">Paid: {money(detail.amountPaid)}</div>
              <div>Balance: {money(detail.balance)}</div>
            </div>
            {detail.status !== "REVERSED" && (
              <div className="flex justify-end border-t pt-3">
                <PermissionGate permission="SALES_CANCEL">
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => reverse(detail)}
                  >
                    Reverse Sale
                  </button>
                </PermissionGate>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
