import { useMemo, useState } from "react";
import api from "../api/client";
import { useApi } from "../api/useApi";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import ErrorMessage from "../components/ErrorMessage";
import PermissionGate from "../components/PermissionGate";

const REASONS = [
  "DAMAGED",
  "LOST",
  "EXPIRED",
  "THEFT",
  "COUNTING_ERROR",
  "DATA_CORRECTION",
  "OPENING_BALANCE",
];

const money = (value) =>
  `GHS ${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function AdjustmentMetric({ label, value, note, icon, accent = false }) {
  return (
    <div className="card flex min-h-[108px] items-start justify-between p-4">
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

function AdjustmentAction({ children, className, onClick }) {
  return (
    <button
      type="button"
      className={className}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      {children}
    </button>
  );
}

export default function StockAdjustments() {
  const {
    data,
    loading,
    error: loadError,
    refetch,
  } = useApi("/stock-adjustments");
  const { data: warehouses } = useApi("/warehouses");
  const { data: products } = useApi("/products", {
    params: { pageSize: 500 },
  });

  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("");
  const [reasonFilter, setReasonFilter] = useState("");
  const [form, setForm] = useState({
    warehouseId: "",
    reason: "COUNTING_ERROR",
    notes: "",
  });
  const [items, setItems] = useState([{ productId: "", quantity: 0 }]);

  const adjustments = data?.data || [];
  const warehouseRows = warehouses?.data || [];

  const metrics = useMemo(() => {
    const pending = adjustments.filter(
      (adjustment) => adjustment.status === "PENDING_APPROVAL",
    );
    const quantityVariance = adjustments.reduce(
      (sum, adjustment) =>
        sum +
        (adjustment.items || []).reduce(
          (itemSum, item) => itemSum + Number(item.quantityAdjusted || 0),
          0,
        ),
      0,
    );
    const financialImpact = adjustments.reduce(
      (sum, adjustment) =>
        sum +
        (adjustment.items || []).reduce(
          (itemSum, item) =>
            itemSum +
            Math.abs(Number(item.quantityAdjusted || 0)) *
              Number(item.product?.costPrice || 0),
          0,
        ),
      0,
    );
    return {
      pending: pending.length,
      quantityVariance,
      financialImpact,
    };
  }, [adjustments]);

  const filteredAdjustments = adjustments.filter((adjustment) => {
    const query = q.trim().toLowerCase();
    const matchesSearch =
      !query ||
      [
        adjustment.adjustmentNumber,
        adjustment.warehouse?.name,
        adjustment.reason,
        adjustment.status,
        adjustment.notes,
        ...(adjustment.items || []).flatMap((item) => [
          item.product?.sku,
          item.product?.name,
        ]),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    const matchesWarehouse =
      !warehouseFilter || adjustment.warehouseId === warehouseFilter;
    const matchesReason = !reasonFilter || adjustment.reason === reasonFilter;
    return matchesSearch && matchesWarehouse && matchesReason;
  });

  const openCreate = () => {
    setOpen(true);
    setForm({
      warehouseId: "",
      reason: "COUNTING_ERROR",
      notes: "",
    });
    setItems([{ productId: "", quantity: 0 }]);
    setError(null);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post("/stock-adjustments", {
        ...form,
        items: items.filter((item) => item.productId && item.quantity !== 0),
      });
      setOpen(false);
      refetch();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const act = async (adjustment, action) => {
    setError(null);
    try {
      await api.post(`/stock-adjustments/${adjustment.id}/${action}`);
      refetch();
    } catch (err) {
      setError(err);
    }
  };

  const updateItem = (index, patch) => {
    setItems((currentItems) =>
      currentItems.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-lg text-lime-300 shadow-sm">
          ↕
        </span>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
              Stock Adjustments
            </h1>
            <span className="rounded-full border border-lime-200 bg-lime-50 px-2 py-0.5 text-[10px] font-semibold text-lime-800">
              Inventory Ledger
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-500 sm:text-sm">
            Review and approve manual stock corrections.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <AdjustmentMetric
          label="Total Adjustments"
          value={loading ? "—" : adjustments.length.toLocaleString()}
          note="All recorded corrections"
          icon="≡"
        />
        <AdjustmentMetric
          label="Net Quantity Variance"
          value={
            loading
              ? "—"
              : `${metrics.quantityVariance > 0 ? "+" : ""}${metrics.quantityVariance.toLocaleString()} units`
          }
          note="Combined change across records"
          icon="↕"
        />
        <AdjustmentMetric
          label="Financial Impact"
          value={loading ? "—" : money(metrics.financialImpact)}
          note="Estimated at product cost"
          icon="GH"
          accent
        />
        <AdjustmentMetric
          label="Pending Approvals"
          value={loading ? "—" : metrics.pending.toLocaleString()}
          note="Awaiting review"
          icon="◷"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-gray-100 p-3 sm:p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="grid min-w-0 gap-2 sm:grid-cols-2 xl:flex">
            <div className="flex w-full overflow-hidden rounded-full border border-gray-200 bg-gray-50 shadow-sm sm:col-span-2 xl:w-72">
              <span
                className="flex w-10 shrink-0 items-center justify-center border-r border-gray-200 text-sm text-gray-500"
                aria-hidden="true"
              >
                ⌕
              </span>
              <input
                className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-xs text-gray-900 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-brand-500"
                placeholder="Search adjustment #, SKU or reason..."
                aria-label="Search stock adjustments"
                value={q}
                onChange={(event) => setQ(event.target.value)}
              />
            </div>
            <select
              className="input sm:w-44"
              value={warehouseFilter}
              onChange={(event) => setWarehouseFilter(event.target.value)}
              aria-label="Filter adjustments by warehouse"
            >
              <option value="">All Warehouses</option>
              {warehouseRows.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </select>
            <select
              className="input sm:w-40"
              value={reasonFilter}
              onChange={(event) => setReasonFilter(event.target.value)}
              aria-label="Filter adjustments by reason"
            >
              <option value="">All Reasons</option>
              {REASONS.map((reason) => (
                <option key={reason} value={reason}>
                  {reason.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>
          <PermissionGate permission="STOCK_ADJUST">
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-full bg-gray-950 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-lime-300 focus:ring-offset-2"
              onClick={openCreate}
            >
              <span className="mr-1.5 text-base leading-none text-lime-300">
                +
              </span>
              New Adjustment
            </button>
          </PermissionGate>
        </div>

        <ErrorMessage error={error} />

        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">
              Stock adjustments could not be loaded.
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
            Loading adjustments...
          </div>
        ) : filteredAdjustments.length ? (
          <>
            <div className="border-b border-gray-100 px-4 py-2 text-[11px] text-gray-400">
              Showing {filteredAdjustments.length} of {adjustments.length} adjustments
            </div>
            <div className="overflow-x-auto">
              <table className="table min-w-[820px]">
                <thead>
                  <tr>
                    <th>Adjustment #</th>
                    <th>Date &amp; Time</th>
                    <th>Warehouse</th>
                    <th>Reason</th>
                    <th>Qty Variance</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAdjustments.map((adjustment) => {
                    const quantityVariance = (adjustment.items || []).reduce(
                      (sum, item) =>
                        sum + Number(item.quantityAdjusted || 0),
                      0,
                    );
                    const itemCount = adjustment.items?.length || 0;
                    return (
                      <tr key={adjustment.id}>
                        <td>
                          <span className="rounded-md bg-gray-100 px-2 py-1 font-mono text-xs font-semibold text-gray-700">
                            {adjustment.adjustmentNumber}
                          </span>
                        </td>
                        <td className="text-xs text-gray-500">
                          {new Date(adjustment.createdAt).toLocaleString()}
                        </td>
                        <td className="text-xs font-medium text-gray-700">
                          {adjustment.warehouse?.name || "-"}
                        </td>
                        <td>
                          <span className="rounded-full bg-gray-100 px-2 py-1 text-[11px] font-semibold text-gray-600">
                            {adjustment.reason?.replace(/_/g, " ") || "-"}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`font-semibold ${
                              quantityVariance > 0
                                ? "text-emerald-700"
                                : quantityVariance < 0
                                  ? "text-red-600"
                                  : "text-gray-700"
                            }`}
                          >
                            {quantityVariance > 0 ? "+" : ""}
                            {quantityVariance.toLocaleString()} units
                          </span>
                          <span className="ml-1 text-[11px] text-gray-400">
                            · {itemCount} items
                          </span>
                        </td>
                        <td>
                          <StatusBadge status={adjustment.status} />
                        </td>
                        <td>
                          {adjustment.status === "PENDING_APPROVAL" && (
                            <PermissionGate permission="STOCK_ADJUST">
                              <div className="flex justify-end gap-1.5">
                                <AdjustmentAction
                                  className="rounded-md bg-lime-300 px-2 py-1 text-[11px] font-semibold text-gray-950 hover:bg-lime-400"
                                  onClick={() => act(adjustment, "approve")}
                                >
                                  Approve &amp; Post
                                </AdjustmentAction>
                                <AdjustmentAction
                                  className="rounded-md border border-gray-200 px-2 py-1 text-[11px] font-semibold text-gray-600 hover:bg-gray-50"
                                  onClick={() => act(adjustment, "reject")}
                                >
                                  Reject
                                </AdjustmentAction>
                              </div>
                            </PermissionGate>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="flex min-h-48 flex-col items-center justify-center px-6 py-10 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-lg text-gray-500">
              ▤
            </span>
            <h2 className="mt-3 text-sm font-semibold text-gray-900">
              No records found
            </h2>
            <p className="mt-1 max-w-sm text-xs text-gray-500">
              {q || warehouseFilter || reasonFilter
                ? "Try changing your search or filters."
                : "Log a manual stock correction for damaged, lost, or found inventory."}
            </p>
            {!q && !warehouseFilter && !reasonFilter && (
              <PermissionGate permission="STOCK_ADJUST">
                <button
                  type="button"
                  className="mt-4 rounded-full bg-lime-300 px-4 py-2 text-xs font-semibold text-gray-950 hover:bg-lime-400"
                  onClick={openCreate}
                >
                  + New Adjustment
                </button>
              </PermissionGate>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-[11px] text-gray-500 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-lime-400 align-middle" />
          Audit trail recorded for manual stock corrections
        </span>
        <span>
          Positive variance adds stock · Negative variance removes stock
        </span>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New Stock Adjustment"
        wide
      >
        <ErrorMessage error={error} />
        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Warehouse *</label>
              <select
                className="input"
                required
                value={form.warehouseId}
                onChange={(event) =>
                  setForm({ ...form, warehouseId: event.target.value })
                }
              >
                <option value="">-- select --</option>
                {warehouseRows.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Reason *</label>
              <select
                className="input"
                value={form.reason}
                onChange={(event) =>
                  setForm({ ...form, reason: event.target.value })
                }
              >
                {REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-xs text-gray-400">
            Enter a positive quantity to increase stock, negative to decrease.
          </p>
          {items.map((item, index) => (
            <div
              key={index}
              className="grid grid-cols-12 items-end gap-2 text-sm"
            >
              <div className="col-span-8">
                <label className="label">Product</label>
                <select
                  className="input"
                  value={item.productId}
                  onChange={(event) =>
                    updateItem(index, { productId: event.target.value })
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
              <div className="col-span-4">
                <label className="label">Quantity (+/-)</label>
                <input
                  className="input"
                  type="number"
                  value={item.quantity}
                  onChange={(event) =>
                    updateItem(index, {
                      quantity: Number(event.target.value),
                    })
                  }
                />
              </div>
            </div>
          ))}
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={() =>
              setItems((currentItems) => [
                ...currentItems,
                { productId: "", quantity: 0 },
              ])
            }
          >
            + Add line
          </button>
          <div>
            <label className="label">Notes</label>
            <textarea
              className="input"
              rows={2}
              value={form.notes}
              onChange={(event) =>
                setForm({ ...form, notes: event.target.value })
              }
            />
          </div>
          <div className="flex justify-end gap-2 border-t pt-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Saving..." : "Submit for Approval"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
