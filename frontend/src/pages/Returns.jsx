import { useState } from "react";
import api from "../api/client";
import { useApi } from "../api/useApi";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import ErrorMessage from "../components/ErrorMessage";
import PermissionGate from "../components/PermissionGate";

const PAGE_SIZE = 10;
const RETURN_STATUSES = [
  "REQUESTED",
  "APPROVED",
  "RECEIVED",
  "REFUNDED",
  "COMPLETED",
  "REJECTED",
];

const money = (value) =>
  `GHS ${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const isThisMonth = (value) => {
  const date = new Date(value);
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth()
  );
};

const dateMatches = (value, filter) => {
  if (filter === "ALL") return true;
  const date = new Date(value);
  const now = new Date();
  if (filter === "THIS_MONTH") return isThisMonth(date);
  if (filter === "TODAY") {
    return date.toDateString() === now.toDateString();
  }
  return true;
};

function ReturnMetric({ label, value, note, icon, accent = false }) {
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

function SearchBox({ value, onChange, placeholder, label }) {
  return (
    <div className="flex min-w-0 overflow-hidden rounded-full border border-gray-200 bg-gray-50 shadow-sm">
      <span
        className="flex w-10 shrink-0 items-center justify-center border-r border-gray-200 text-sm text-gray-500"
        aria-hidden="true"
      >
        ⌕
      </span>
      <input
        className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-xs text-gray-900 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-brand-500"
        placeholder={placeholder}
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function CustomerReturns() {
  const {
    data,
    loading,
    error: loadError,
    refetch,
  } = useApi("/customer-returns");
  const { data: sales } = useApi("/sales");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ saleId: "", reason: "" });
  const [items, setItems] = useState([]);

  const rows = data?.data || [];
  const monthlyRows = rows.filter((ret) => isThisMonth(ret.createdAt));
  const awaitingReview = rows.filter((ret) => ret.status === "REQUESTED").length;
  const awaitingRefund = rows.filter((ret) => ret.status === "RECEIVED").length;
  const completedSales = (sales?.data || []).filter(
    (sale) => sale.status === "COMPLETED",
  ).length;
  const returnRate = completedSales
    ? ((rows.length / completedSales) * 100).toFixed(1)
    : "0.0";

  const filteredRows = rows.filter((ret) => {
    const term = query.trim().toLowerCase();
    const matchesSearch =
      !term ||
      [
        ret.returnNumber,
        ret.sale?.invoiceNumber,
        ret.customer?.name,
        ret.reason,
        ret.status,
        ...(ret.items || []).flatMap((item) => [
          item.product?.name,
          item.product?.sku,
        ]),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    return (
      matchesSearch &&
      (!statusFilter || ret.status === statusFilter) &&
      dateMatches(ret.createdAt, dateFilter)
    );
  });
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pageRows = filteredRows.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  const pickSale = (saleId) => {
    const sale = sales?.data?.find((item) => item.id === saleId);
    setForm((current) => ({ ...current, saleId, customerId: sale?.customerId }));
    setItems(
      (sale?.items || []).map((item) => ({
        saleItemId: item.id,
        productId: item.productId,
        productName: item.product?.name,
        quantity: item.quantity,
        condition: "RESALABLE",
      })),
    );
  };

  const openCreate = () => {
    setOpen(true);
    setForm({ saleId: "", reason: "" });
    setItems([]);
    setError(null);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post("/customer-returns", {
        ...form,
        items: items.filter((item) => item.quantity > 0),
      });
      setOpen(false);
      refetch();
    } catch (requestError) {
      setError(requestError);
    } finally {
      setSaving(false);
    }
  };

  const act = async (ret, action, body) => {
    setError(null);
    try {
      await api.post(`/customer-returns/${ret.id}/${action}`, body);
      refetch();
    } catch (requestError) {
      setError(requestError);
    }
  };

  const updateFilter = (setter, value) => {
    setter(value);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <ReturnMetric
          label="Customer Returns"
          value={loading ? "—" : monthlyRows.length}
          note={`${rows.length} total records`}
          icon="↶"
          accent
        />
        <ReturnMetric
          label="Awaiting Review"
          value={awaitingReview}
          note="Customer requests needing approval"
          icon="◷"
        />
        <ReturnMetric
          label="Pending Refunds / Credits"
          value={awaitingRefund}
          note="Received returns awaiting refund"
          icon="▣"
        />
        <ReturnMetric
          label="Customer Return Rate"
          value={`${returnRate}%`}
          note={`${completedSales} completed sale${completedSales === 1 ? "" : "s"} on record`}
          icon="↗"
          accent
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="grid gap-2 border-b border-gray-100 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-[minmax(230px,1fr)_160px_160px_auto]">
          <SearchBox
            value={query}
            onChange={(value) => updateFilter(setQuery, value)}
            placeholder="Search return #, invoice, customer..."
            label="Search customer returns"
          />
          <select
            className="input rounded-full"
            value={dateFilter}
            onChange={(event) =>
              updateFilter(setDateFilter, event.target.value)
            }
            aria-label="Filter customer returns by date"
          >
            <option value="ALL">All Dates</option>
            <option value="TODAY">Today</option>
            <option value="THIS_MONTH">This Month</option>
          </select>
          <select
            className="input rounded-full"
            value={statusFilter}
            onChange={(event) =>
              updateFilter(setStatusFilter, event.target.value)
            }
            aria-label="Filter customer returns by status"
          >
            <option value="">All Statuses</option>
            {RETURN_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.replace(/_/g, " ")}
              </option>
            ))}
          </select>
          <PermissionGate permission="SALES_RETURN">
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-full bg-lime-300 px-4 py-2 text-xs font-semibold text-gray-950 transition hover:bg-lime-400"
              onClick={openCreate}
            >
              <span className="mr-1 text-base leading-none">+</span>
              New Customer Return
            </button>
          </PermissionGate>
        </div>

        <ErrorMessage error={error} />

        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">
              Customer returns could not be loaded.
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
            Loading customer returns...
          </div>
        ) : pageRows.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="table min-w-[980px]">
                <thead>
                  <tr>
                    <th>Return #</th>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Reference Invoice</th>
                    <th>Items</th>
                    <th>Invoice Total</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((ret) => (
                    <tr key={ret.id}>
                      <td>
                        <span className="rounded-md bg-gray-100 px-2 py-1 font-mono text-[10px] font-semibold text-gray-700">
                          {ret.returnNumber}
                        </span>
                      </td>
                      <td className="text-xs text-gray-500">
                        {new Date(ret.createdAt).toLocaleDateString()}
                      </td>
                      <td className="text-xs font-semibold text-gray-800">
                        {ret.customer?.name || "Walk-in"}
                      </td>
                      <td className="font-mono text-[10px] text-gray-600">
                        {ret.sale?.invoiceNumber || "—"}
                      </td>
                      <td>
                        <span className="rounded-full bg-gray-100 px-2 py-1 text-[10px] font-semibold text-gray-600">
                          {(ret.items || []).reduce(
                            (sum, item) => sum + Number(item.quantity || 0),
                            0,
                          )}{" "}
                          units
                        </span>
                      </td>
                      <td className="font-mono text-xs font-semibold text-gray-800">
                        {money(ret.sale?.total)}
                      </td>
                      <td>
                        <StatusBadge status={ret.status} />
                      </td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1.5">
                          {ret.status === "REQUESTED" && (
                            <PermissionGate permission="SALES_RETURN">
                              <button
                                type="button"
                                className="rounded-full border border-gray-200 px-2.5 py-1.5 text-[10px] font-semibold text-gray-700 hover:bg-gray-50"
                                onClick={() => act(ret, "approve")}
                              >
                                Approve
                              </button>
                            </PermissionGate>
                          )}
                          {ret.status === "APPROVED" && (
                            <PermissionGate permission="SALES_RETURN">
                              <button
                                type="button"
                                className="rounded-full bg-lime-300 px-2.5 py-1.5 text-[10px] font-semibold text-gray-950 hover:bg-lime-400"
                                onClick={() => act(ret, "receive")}
                              >
                                Receive
                              </button>
                            </PermissionGate>
                          )}
                          {ret.status === "RECEIVED" && (
                            <PermissionGate permission="SALES_RETURN">
                              <button
                                type="button"
                                className="rounded-full border border-gray-200 px-2.5 py-1.5 text-[10px] font-semibold text-gray-700 hover:bg-gray-50"
                                onClick={() =>
                                  act(ret, "refund", { amount: 0 })
                                }
                              >
                                Mark Refunded
                              </button>
                            </PermissionGate>
                          )}
                          {ret.status === "REFUNDED" && (
                            <PermissionGate permission="SALES_RETURN">
                              <button
                                type="button"
                                className="rounded-full bg-lime-300 px-2.5 py-1.5 text-[10px] font-semibold text-gray-950 hover:bg-lime-400"
                                onClick={() => act(ret, "complete")}
                              >
                                Complete
                              </button>
                            </PermissionGate>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-[11px] text-gray-500">
              <span>
                Showing {(page - 1) * PAGE_SIZE + 1}–
                {Math.min(page * PAGE_SIZE, filteredRows.length)} of{" "}
                {filteredRows.length} customer returns
              </span>
              {pageCount > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="rounded-md border border-gray-200 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={page === 1}
                    onClick={() => setPage((current) => current - 1)}
                  >
                    Previous
                  </button>
                  <span className="px-2">
                    Page {page} of {pageCount}
                  </span>
                  <button
                    type="button"
                    className="rounded-md border border-gray-200 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={page === pageCount}
                    onClick={() => setPage((current) => current + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-gray-50 text-lg text-gray-600">
              ↶
            </span>
            <h2 className="mt-3 text-sm font-semibold text-gray-900">
              No customer returns found
            </h2>
            <p className="mt-1 max-w-sm text-xs text-gray-500">
              {query || statusFilter || dateFilter !== "ALL"
                ? "Try changing the search or filters."
                : "Create a return request from an original customer invoice."}
            </p>
            {!query && !statusFilter && dateFilter === "ALL" && (
              <PermissionGate permission="SALES_RETURN">
                <button
                  type="button"
                  className="mt-4 rounded-full bg-lime-300 px-4 py-2 text-xs font-semibold text-gray-950 hover:bg-lime-400"
                  onClick={openCreate}
                >
                  + New Customer Return
                </button>
              </PermissionGate>
            )}
          </div>
        )}
      </section>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New Customer Return"
        wide
      >
        <ErrorMessage error={error} />
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="label">Original Invoice *</label>
            <select
              className="input"
              required
              value={form.saleId}
              onChange={(event) => pickSale(event.target.value)}
            >
              <option value="">-- select --</option>
              {(sales?.data || []).map((sale) => (
                <option key={sale.id} value={sale.id}>
                  {sale.invoiceNumber} — {sale.customer?.name || "Walk-in"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Reason</label>
            <input
              className="input"
              value={form.reason}
              onChange={(event) =>
                setForm({ ...form, reason: event.target.value })
              }
            />
          </div>
          {items.map((item, index) => (
            <div
              key={item.saleItemId}
              className="grid grid-cols-12 items-end gap-2 rounded-lg border border-gray-100 bg-gray-50/70 p-3 text-sm"
            >
              <div className="col-span-12 sm:col-span-5 font-medium text-gray-800">
                {item.productName}
              </div>
              <div className="col-span-5 sm:col-span-3">
                <label className="label">Qty</label>
                <input
                  className="input"
                  type="number"
                  min="1"
                  max={item.quantity}
                  value={item.quantity}
                  onChange={(event) =>
                    setItems((currentItems) =>
                      currentItems.map((currentItem, itemIndex) =>
                        itemIndex === index
                          ? {
                              ...currentItem,
                              quantity: Number(event.target.value),
                            }
                          : currentItem,
                      ),
                    )
                  }
                />
              </div>
              <div className="col-span-7 sm:col-span-4">
                <label className="label">Condition</label>
                <select
                  className="input"
                  value={item.condition}
                  onChange={(event) =>
                    setItems((currentItems) =>
                      currentItems.map((currentItem, itemIndex) =>
                        itemIndex === index
                          ? { ...currentItem, condition: event.target.value }
                          : currentItem,
                      ),
                    )
                  }
                >
                  <option value="RESALABLE">Resalable</option>
                  <option value="DAMAGED">Damaged</option>
                </select>
              </div>
            </div>
          ))}
          <div className="flex justify-end gap-2 border-t pt-3">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={saving || !items.some((item) => item.quantity > 0)}
            >
              {saving ? "Saving..." : "Create Return"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function SupplierReturns() {
  const {
    data,
    loading,
    error: loadError,
    refetch,
  } = useApi("/supplier-returns");
  const { data: suppliers } = useApi("/suppliers");
  const { data: products } = useApi("/products", {
    params: { pageSize: 200 },
  });
  const { data: warehouses } = useApi("/warehouses");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ supplierId: "", reason: "" });
  const [items, setItems] = useState([{ productId: "", quantity: 1 }]);
  const [sendWarehouseId, setSendWarehouseId] = useState("");

  const rows = data?.data || [];
  const monthlyRows = rows.filter((ret) => isThisMonth(ret.createdAt));
  const awaitingApproval = rows.filter(
    (ret) => ret.status === "REQUESTED",
  ).length;
  const awaitingDispatch = rows.filter(
    (ret) => ret.status === "APPROVED",
  ).length;
  const completedRows = rows.filter(
    (ret) => ret.status === "COMPLETED",
  ).length;

  const filteredRows = rows.filter((ret) => {
    const term = query.trim().toLowerCase();
    const matchesSearch =
      !term ||
      [
        ret.returnNumber,
        ret.supplier?.name,
        ret.goodsReceiptId,
        ret.reason,
        ret.status,
        ...(ret.items || []).flatMap((item) => [
          item.product?.name,
          item.product?.sku,
        ]),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    return (
      matchesSearch &&
      (!statusFilter || ret.status === statusFilter) &&
      dateMatches(ret.createdAt, dateFilter)
    );
  });
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pageRows = filteredRows.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  const openCreate = () => {
    setOpen(true);
    setForm({ supplierId: "", reason: "" });
    setItems([{ productId: "", quantity: 1 }]);
    setError(null);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post("/supplier-returns", {
        ...form,
        items: items.filter((item) => item.productId),
      });
      setOpen(false);
      refetch();
    } catch (requestError) {
      setError(requestError);
    } finally {
      setSaving(false);
    }
  };

  const act = async (ret, action, body) => {
    setError(null);
    try {
      await api.post(`/supplier-returns/${ret.id}/${action}`, body);
      refetch();
    } catch (requestError) {
      setError(requestError);
    }
  };

  const updateFilter = (setter, value) => {
    setter(value);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <ReturnMetric
          label="Supplier Returns"
          value={loading ? "—" : monthlyRows.length}
          note={`${rows.length} total records`}
          icon="⇢"
          accent
        />
        <ReturnMetric
          label="Awaiting Approval"
          value={awaitingApproval}
          note="Requests not yet approved"
          icon="◷"
        />
        <ReturnMetric
          label="Approved to Dispatch"
          value={awaitingDispatch}
          note="Awaiting warehouse dispatch"
          icon="▣"
        />
        <ReturnMetric
          label="Completed Returns"
          value={completedRows}
          note="Goods sent back to suppliers"
          icon="✓"
          accent
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="grid gap-2 border-b border-gray-100 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-[minmax(230px,1fr)_160px_160px_auto]">
          <SearchBox
            value={query}
            onChange={(value) => updateFilter(setQuery, value)}
            placeholder="Search return #, supplier, SKU..."
            label="Search supplier returns"
          />
          <select
            className="input rounded-full"
            value={dateFilter}
            onChange={(event) =>
              updateFilter(setDateFilter, event.target.value)
            }
            aria-label="Filter supplier returns by date"
          >
            <option value="ALL">All Dates</option>
            <option value="TODAY">Today</option>
            <option value="THIS_MONTH">This Month</option>
          </select>
          <select
            className="input rounded-full"
            value={statusFilter}
            onChange={(event) =>
              updateFilter(setStatusFilter, event.target.value)
            }
            aria-label="Filter supplier returns by status"
          >
            <option value="">All Statuses</option>
            {RETURN_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.replace(/_/g, " ")}
              </option>
            ))}
          </select>
          <PermissionGate permission="PURCHASE_CREATE">
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-full bg-lime-300 px-4 py-2 text-xs font-semibold text-gray-950 transition hover:bg-lime-400"
              onClick={openCreate}
            >
              <span className="mr-1 text-base leading-none">+</span>
              New Supplier Return
            </button>
          </PermissionGate>
        </div>

        <ErrorMessage error={error} />

        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">
              Supplier returns could not be loaded.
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
            Loading supplier returns...
          </div>
        ) : pageRows.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="table min-w-[1050px]">
                <thead>
                  <tr>
                    <th>Return #</th>
                    <th>Date</th>
                    <th>Supplier</th>
                    <th>Goods Receipt</th>
                    <th>Items</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((ret) => (
                    <tr key={ret.id}>
                      <td>
                        <span className="rounded-md bg-gray-100 px-2 py-1 font-mono text-[10px] font-semibold text-gray-700">
                          {ret.returnNumber}
                        </span>
                      </td>
                      <td className="text-xs text-gray-500">
                        {new Date(ret.createdAt).toLocaleDateString()}
                      </td>
                      <td className="text-xs font-semibold text-gray-800">
                        {ret.supplier?.name || "—"}
                      </td>
                      <td className="font-mono text-[10px] text-gray-600">
                        {ret.goodsReceiptId ? "GRN linked" : "—"}
                      </td>
                      <td>
                        <span className="rounded-full bg-gray-100 px-2 py-1 text-[10px] font-semibold text-gray-600">
                          {(ret.items || []).reduce(
                            (sum, item) => sum + Number(item.quantity || 0),
                            0,
                          )}{" "}
                          units
                        </span>
                      </td>
                      <td className="max-w-40 truncate text-xs text-gray-500">
                        {ret.reason || "—"}
                      </td>
                      <td>
                        <StatusBadge status={ret.status} />
                      </td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {ret.status === "REQUESTED" && (
                            <PermissionGate permission="PURCHASE_APPROVE">
                              <button
                                type="button"
                                className="rounded-full border border-gray-200 px-2.5 py-1.5 text-[10px] font-semibold text-gray-700 hover:bg-gray-50"
                                onClick={() => act(ret, "approve")}
                              >
                                Approve
                              </button>
                            </PermissionGate>
                          )}
                          {ret.status === "APPROVED" && (
                            <PermissionGate permission="PURCHASE_APPROVE">
                              <>
                                <select
                                  className="input !w-32 !py-1 !text-[10px]"
                                  value={sendWarehouseId}
                                  onChange={(event) =>
                                    setSendWarehouseId(event.target.value)
                                  }
                                  aria-label={`Warehouse for ${ret.returnNumber}`}
                                >
                                  <option value="">Warehouse...</option>
                                  {(warehouses?.data || []).map((warehouse) => (
                                    <option
                                      key={warehouse.id}
                                      value={warehouse.id}
                                    >
                                      {warehouse.name}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  className="rounded-full bg-lime-300 px-2.5 py-1.5 text-[10px] font-semibold text-gray-950 hover:bg-lime-400 disabled:cursor-not-allowed disabled:opacity-50"
                                  disabled={!sendWarehouseId}
                                  onClick={() =>
                                    act(ret, "send", {
                                      warehouseId: sendWarehouseId,
                                    })
                                  }
                                >
                                  Send
                                </button>
                              </>
                            </PermissionGate>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-[11px] text-gray-500">
              <span>
                Showing {(page - 1) * PAGE_SIZE + 1}–
                {Math.min(page * PAGE_SIZE, filteredRows.length)} of{" "}
                {filteredRows.length} supplier returns
              </span>
              {pageCount > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="rounded-md border border-gray-200 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={page === 1}
                    onClick={() => setPage((current) => current - 1)}
                  >
                    Previous
                  </button>
                  <span className="px-2">
                    Page {page} of {pageCount}
                  </span>
                  <button
                    type="button"
                    className="rounded-md border border-gray-200 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={page === pageCount}
                    onClick={() => setPage((current) => current + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-gray-50 text-lg text-gray-600">
              ⇢
            </span>
            <h2 className="mt-3 text-sm font-semibold text-gray-900">
              No supplier returns found
            </h2>
            <p className="mt-1 max-w-sm text-xs text-gray-500">
              {query || statusFilter || dateFilter !== "ALL"
                ? "Try changing the search or filters."
                : "Create a return request to begin the supplier return process."}
            </p>
            {!query && !statusFilter && dateFilter === "ALL" && (
              <PermissionGate permission="PURCHASE_CREATE">
                <button
                  type="button"
                  className="mt-4 rounded-full bg-lime-300 px-4 py-2 text-xs font-semibold text-gray-950 hover:bg-lime-400"
                  onClick={openCreate}
                >
                  + New Supplier Return
                </button>
              </PermissionGate>
            )}
          </div>
        )}
      </section>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New Supplier Return"
        wide
      >
        <ErrorMessage error={error} />
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="label">Supplier *</label>
            <select
              className="input"
              required
              value={form.supplierId}
              onChange={(event) =>
                setForm({ ...form, supplierId: event.target.value })
              }
            >
              <option value="">-- select --</option>
              {(suppliers?.data || []).map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Reason</label>
            <input
              className="input"
              value={form.reason}
              onChange={(event) =>
                setForm({ ...form, reason: event.target.value })
              }
            />
          </div>
          {items.map((item, index) => (
            <div
              key={index}
              className="grid grid-cols-12 items-end gap-2 rounded-lg border border-gray-100 bg-gray-50/70 p-3"
            >
              <div className="col-span-12 sm:col-span-8">
                <label className="label">Product</label>
                <select
                  className="input"
                  required
                  value={item.productId}
                  onChange={(event) =>
                    setItems((currentItems) =>
                      currentItems.map((currentItem, itemIndex) =>
                        itemIndex === index
                          ? { ...currentItem, productId: event.target.value }
                          : currentItem,
                      ),
                    )
                  }
                >
                  <option value="">-- select --</option>
                  {(products?.data || []).map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.sku} — {product.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-8 sm:col-span-3">
                <label className="label">Qty</label>
                <input
                  className="input"
                  type="number"
                  min="1"
                  required
                  value={item.quantity}
                  onChange={(event) =>
                    setItems((currentItems) =>
                      currentItems.map((currentItem, itemIndex) =>
                        itemIndex === index
                          ? {
                              ...currentItem,
                              quantity: Number(event.target.value),
                            }
                          : currentItem,
                      ),
                    )
                  }
                />
              </div>
              <button
                type="button"
                className="btn-secondary col-span-4 !px-2 sm:col-span-1"
                aria-label={`Remove product line ${index + 1}`}
                disabled={items.length === 1}
                onClick={() =>
                  setItems((currentItems) =>
                    currentItems.filter(
                      (_currentItem, itemIndex) => itemIndex !== index,
                    ),
                  )
                }
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={() =>
              setItems((currentItems) => [
                ...currentItems,
                { productId: "", quantity: 1 },
              ])
            }
          >
            + Add line
          </button>
          <div className="flex justify-end gap-2 border-t pt-3">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={
                saving ||
                !items.length ||
                items.some((item) => !item.productId || item.quantity < 1)
              }
            >
              {saving ? "Saving..." : "Create Return"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function Returns() {
  const [tab, setTab] = useState("customer");

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-lg text-lime-300 shadow-sm">
            ↶
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
                Returns
              </h1>
              <span className="rounded-full border border-gray-200 bg-gray-100 px-2.5 py-1 text-[10px] font-semibold text-gray-600">
                RMA &amp; Credit Notes
              </span>
            </div>
            <p className="mt-1 text-xs text-gray-500 sm:text-sm">
              Manage customer returns and supplier credits in one place.
            </p>
          </div>
        </div>
      </header>

      <div className="flex w-fit max-w-full gap-1 rounded-full border border-gray-200 bg-gray-100 p-1">
        <button
          type="button"
          className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
            tab === "customer"
              ? "bg-gray-950 text-white shadow-sm"
              : "text-gray-600 hover:bg-white"
          }`}
          onClick={() => setTab("customer")}
        >
          Customer Returns
        </button>
        <button
          type="button"
          className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
            tab === "supplier"
              ? "bg-gray-950 text-white shadow-sm"
              : "text-gray-600 hover:bg-white"
          }`}
          onClick={() => setTab("supplier")}
        >
          Supplier Returns
        </button>
      </div>

      {tab === "customer" ? <CustomerReturns /> : <SupplierReturns />}

      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-[11px] text-gray-500 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-lime-400 align-middle" />
          Inventory updates when customer returns are received or supplier returns are sent
        </span>
        <span>Return status is tracked through each approval stage</span>
      </div>
    </div>
  );
}
