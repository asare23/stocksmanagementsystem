import { useMemo, useState } from "react";
import api from "../api/client";
import { useApi } from "../api/useApi";
import DataTable from "../components/DataTable";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import ErrorMessage from "../components/ErrorMessage";
import PermissionGate from "../components/PermissionGate";

const ACTIVE_STATUSES = ["REQUESTED", "APPROVED", "DISPATCHED"];
const STATUS_OPTIONS = [
  "DRAFT",
  "REQUESTED",
  "APPROVED",
  "DISPATCHED",
  "COMPLETED",
  "CANCELLED",
];

function TransferMetric({ label, value, note, icon, accent = false }) {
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

function ActionButton({ children, className, onClick }) {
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

export default function StockTransfers() {
  const { data, loading, refetch } = useApi("/stock-transfers");
  const { data: warehouses } = useApi("/warehouses");
  const { data: products } = useApi("/products", {
    params: { pageSize: 500 },
  });

  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState("");
  const [routeFilter, setRouteFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [form, setForm] = useState({
    fromWarehouseId: "",
    toWarehouseId: "",
    notes: "",
  });
  const [items, setItems] = useState([{ productId: "", quantity: 1 }]);

  const transfers = data?.data || [];
  const warehouseRows = warehouses?.data || [];

  const metrics = useMemo(() => {
    const currentMonthStart = new Date();
    currentMonthStart.setDate(1);
    currentMonthStart.setHours(0, 0, 0, 0);
    const active = transfers.filter((transfer) =>
      ACTIVE_STATUSES.includes(transfer.status),
    );
    const completedThisMonth = transfers.filter((transfer) => {
      if (transfer.status !== "COMPLETED" || !transfer.receivedAt) return false;
      return new Date(transfer.receivedAt) >= currentMonthStart;
    });
    const inTransit = transfers
      .filter((transfer) => transfer.status === "DISPATCHED")
      .reduce(
        (sum, transfer) =>
          sum +
          (transfer.items || []).reduce(
            (itemSum, item) => itemSum + Number(item.quantity || 0),
            0,
          ),
        0,
      );
    const completedCount = transfers.filter(
      (transfer) => transfer.status === "COMPLETED",
    ).length;
    const completionRate = transfers.length
      ? Math.round((completedCount / transfers.length) * 100)
      : 0;
    return {
      active: active.length,
      completedThisMonth: completedThisMonth.length,
      inTransit,
      completionRate,
    };
  }, [transfers]);

  const filteredTransfers = transfers.filter((transfer) => {
    const query = q.trim().toLowerCase();
    const matchesSearch =
      !query ||
      [
        transfer.transferNumber,
        transfer.fromWarehouse?.name,
        transfer.toWarehouse?.name,
        transfer.status,
        ...(transfer.items || []).flatMap((item) => [
          item.product?.sku,
          item.product?.name,
        ]),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    const matchesRoute =
      !routeFilter ||
      transfer.fromWarehouseId === routeFilter ||
      transfer.toWarehouseId === routeFilter;
    const matchesStatus = !statusFilter || transfer.status === statusFilter;
    return matchesSearch && matchesRoute && matchesStatus;
  });

  const openCreate = () => {
    setOpen(true);
    setForm({ fromWarehouseId: "", toWarehouseId: "", notes: "" });
    setItems([{ productId: "", quantity: 1 }]);
    setError(null);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post("/stock-transfers", {
        ...form,
        items: items.filter((item) => item.productId),
      });
      setOpen(false);
      refetch();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const act = async (transfer, action) => {
    setError(null);
    try {
      await api.post(`/stock-transfers/${transfer.id}/${action}`);
      refetch();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-lg text-lime-300 shadow-sm">
            ⇄
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
                Stock Transfers
              </h1>
              <span className="rounded-full border border-lime-200 bg-lime-50 px-2 py-0.5 text-[10px] font-semibold text-lime-800">
                Inter-Branch
              </span>
            </div>
            <p className="mt-1 text-xs text-gray-500 sm:text-sm">
              Track stock moving between warehouses and branches.
            </p>
          </div>
        </div>
        <div className="flex w-full overflow-hidden rounded-full border border-gray-200 bg-white shadow-sm sm:max-w-xs">
          <span
            className="flex w-10 shrink-0 items-center justify-center border-r border-gray-100 text-sm text-gray-400"
            aria-hidden="true"
          >
            ⌕
          </span>
          <input
            className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-xs text-gray-900 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-brand-500"
            placeholder="Search transfer, product or SKU..."
            aria-label="Search stock transfers"
            value={q}
            onChange={(event) => setQ(event.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <TransferMetric
          label="Active Transfers"
          value={loading ? "—" : metrics.active}
          note="Requested, approved or in transit"
          icon="⇄"
        />
        <TransferMetric
          label="Completed This Month"
          value={loading ? "—" : metrics.completedThisMonth}
          note="Received at destination"
          icon="✓"
        />
        <TransferMetric
          label="Units in Transit"
          value={loading ? "—" : metrics.inTransit.toLocaleString()}
          note="Across dispatched transfers"
          icon="▤"
        />
        <TransferMetric
          label="Completion Rate"
          value={loading ? "—" : `${metrics.completionRate}%`}
          note="Transfers successfully received"
          icon="◎"
          accent
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-gray-100 p-3 sm:p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:flex">
            <select
              className="input sm:w-56"
              value={routeFilter}
              onChange={(event) => setRouteFilter(event.target.value)}
              aria-label="Filter transfers by source or destination"
            >
              <option value="">All Branches (Source / Dest.)</option>
              {warehouseRows.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </select>
            <select
              className="input sm:w-40"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="Filter transfers by status"
            >
              <option value="">Status: All</option>
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>
          <PermissionGate permission="STOCK_TRANSFER">
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-full bg-lime-300 px-4 py-2 text-sm font-semibold text-gray-950 shadow-sm transition-colors hover:bg-lime-400 focus:outline-none focus:ring-2 focus:ring-lime-300 focus:ring-offset-2"
              onClick={openCreate}
            >
              <span className="mr-1.5 text-base leading-none">+</span>
              New Transfer
            </button>
          </PermissionGate>
        </div>

        <ErrorMessage error={error} />

        {loading ? (
          <div className="p-10 text-center text-sm text-gray-400">
            Loading transfers...
          </div>
        ) : filteredTransfers.length ? (
          <>
            <div className="border-b border-gray-100 px-4 py-2 text-[11px] text-gray-400">
              Showing {filteredTransfers.length} of {transfers.length} transfers
            </div>
            <div className="overflow-x-auto">
              <table className="table min-w-[820px]">
                <thead>
                  <tr>
                    <th>Transfer #</th>
                    <th>Source Branch</th>
                    <th>Destination Branch</th>
                    <th>Items / Units</th>
                    <th>Status</th>
                    <th>Date</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransfers.map((transfer) => {
                    const itemCount = transfer.items?.length || 0;
                    const unitCount = (transfer.items || []).reduce(
                      (sum, item) => sum + Number(item.quantity || 0),
                      0,
                    );
                    return (
                      <tr key={transfer.id}>
                        <td>
                          <span className="rounded-md bg-gray-100 px-2 py-1 font-mono text-xs font-semibold text-gray-700">
                            {transfer.transferNumber}
                          </span>
                        </td>
                        <td className="text-xs font-medium text-gray-700">
                          {transfer.fromWarehouse?.name || "-"}
                        </td>
                        <td className="text-xs font-medium text-gray-700">
                          {transfer.toWarehouse?.name || "-"}
                        </td>
                        <td>
                          <span className="font-semibold text-gray-900">
                            {itemCount}
                          </span>
                          <span className="ml-1 text-xs text-gray-400">
                            items · {unitCount.toLocaleString()} units
                          </span>
                        </td>
                        <td>
                          <StatusBadge status={transfer.status} />
                        </td>
                        <td className="text-xs text-gray-500">
                          {new Date(transfer.createdAt).toLocaleDateString()}
                        </td>
                        <td>
                          <div className="flex justify-end gap-1.5">
                            {transfer.status === "REQUESTED" && (
                              <PermissionGate permission="STOCK_TRANSFER">
                                <ActionButton
                                  className="rounded-md border border-gray-200 px-2 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
                                  onClick={() => act(transfer, "approve")}
                                >
                                  Approve
                                </ActionButton>
                              </PermissionGate>
                            )}
                            {transfer.status === "APPROVED" && (
                              <PermissionGate permission="STOCK_TRANSFER">
                                <ActionButton
                                  className="rounded-md border border-gray-200 px-2 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
                                  onClick={() => act(transfer, "dispatch")}
                                >
                                  Dispatch
                                </ActionButton>
                              </PermissionGate>
                            )}
                            {transfer.status === "DISPATCHED" && (
                              <PermissionGate permission="STOCK_TRANSFER">
                                <ActionButton
                                  className="rounded-md bg-lime-300 px-2 py-1 text-[11px] font-semibold text-gray-950 hover:bg-lime-400"
                                  onClick={() => act(transfer, "receive")}
                                >
                                  Receive
                                </ActionButton>
                              </PermissionGate>
                            )}
                            {["REQUESTED", "APPROVED"].includes(
                              transfer.status,
                            ) && (
                              <PermissionGate permission="STOCK_TRANSFER">
                                <ActionButton
                                  className="rounded-md border border-red-100 px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                                  onClick={() => act(transfer, "cancel")}
                                >
                                  Cancel
                                </ActionButton>
                              </PermissionGate>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100 text-xl text-gray-500">
              ⇄
            </span>
            <h2 className="mt-3 text-sm font-semibold text-gray-900">
              No transfers found
            </h2>
            <p className="mt-1 max-w-sm text-xs text-gray-500">
              {q || routeFilter || statusFilter
                ? "Try changing your search or filters."
                : "Create a transfer to move stock between branches or warehouses."}
            </p>
            {!q && !routeFilter && !statusFilter && (
              <PermissionGate permission="STOCK_TRANSFER">
                <button
                  type="button"
                  className="mt-4 rounded-full bg-gray-950 px-4 py-2 text-xs font-semibold text-white hover:bg-gray-800"
                  onClick={openCreate}
                >
                  + New Transfer
                </button>
              </PermissionGate>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-[11px] text-gray-500 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-lime-400 align-middle" />
          Transfer overview · {metrics.active} active route
          {metrics.active === 1 ? "" : "s"}
        </span>
        <span>{metrics.inTransit.toLocaleString()} units currently in transit</span>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New Stock Transfer"
        wide
      >
        <ErrorMessage error={error} />
        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">From Warehouse *</label>
              <select
                className="input"
                required
                value={form.fromWarehouseId}
                onChange={(event) =>
                  setForm({ ...form, fromWarehouseId: event.target.value })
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
              <label className="label">To Warehouse *</label>
              <select
                className="input"
                required
                value={form.toWarehouseId}
                onChange={(event) =>
                  setForm({ ...form, toWarehouseId: event.target.value })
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
          </div>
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
                    setItems(
                      items.map((current, currentIndex) =>
                        currentIndex === index
                          ? { ...current, productId: event.target.value }
                          : current,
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
              <div className="col-span-4">
                <label className="label">Qty</label>
                <input
                  className="input"
                  type="number"
                  min="1"
                  required={Boolean(item.productId)}
                  value={item.quantity}
                  onChange={(event) =>
                    setItems(
                      items.map((current, currentIndex) =>
                        currentIndex === index
                          ? { ...current, quantity: Number(event.target.value) }
                          : current,
                      ),
                    )
                  }
                />
              </div>
            </div>
          ))}
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={() =>
              setItems([...items, { productId: "", quantity: 1 }])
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
              {saving ? "Saving..." : "Request Transfer"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
