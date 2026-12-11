import { useMemo, useState } from "react";
import api from "../api/client";
import { useApi } from "../api/useApi";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import ErrorMessage from "../components/ErrorMessage";
import PermissionGate from "../components/PermissionGate";

const IN_PROGRESS_STATUSES = ["LOCKED", "COUNTING", "REVIEW", "APPROVED"];

function CountMetric({ label, value, note, icon, accent = false }) {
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

function CountAction({ children, className, onClick }) {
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

export default function StockCounts() {
  const {
    data,
    loading,
    error: loadError,
    refetch,
  } = useApi("/stock-counts");
  const { data: warehouses } = useApi("/warehouses");

  const [open, setOpen] = useState(false);
  const [warehouseId, setWarehouseId] = useState("");
  const [createWarehouseId, setCreateWarehouseId] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [detail, setDetail] = useState(null);
  const [physicals, setPhysicals] = useState({});

  const counts = data?.data || [];
  const warehouseRows = warehouses?.data || [];

  const metrics = useMemo(() => {
    const activeCounts = counts.filter(
      (count) =>
        count.status !== "COMPLETED" && count.status !== "CANCELLED",
    );
    const pendingDrafts = counts.filter((count) => count.status === "DRAFT");
    const uniqueProducts = new Set();
    let auditedItems = 0;
    let discrepancies = 0;

    counts.forEach((count) => {
      (count.items || []).forEach((item) => {
        uniqueProducts.add(item.productId);
        if (item.physicalQuantity !== null && item.physicalQuantity !== undefined) {
          auditedItems += 1;
          if (Number(item.difference || 0) !== 0) discrepancies += 1;
        }
      });
    });

    const completed = counts
      .filter((count) => count.status === "COMPLETED")
      .sort(
        (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt),
      )[0];

    return {
      activeCounts: activeCounts.length,
      pendingDrafts: pendingDrafts.length,
      uniqueProducts: uniqueProducts.size,
      discrepancies,
      varianceRate: auditedItems
        ? Math.round((discrepancies / auditedItems) * 100)
        : 0,
      completed,
    };
  }, [counts]);

  const filteredCounts = counts.filter((count) => {
    const normalizedQuery = query.trim().toLowerCase();
    const matchesSearch =
      !normalizedQuery ||
      [
        count.countNumber,
        count.warehouse?.name,
        count.status,
        ...(count.items || []).flatMap((item) => [
          item.product?.sku,
          item.product?.name,
        ]),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedQuery));

    const matchesWarehouse =
      !warehouseId || count.warehouseId === warehouseId;
    const matchesStatus =
      statusFilter === "ALL" ||
      (statusFilter === "IN_PROGRESS"
        ? IN_PROGRESS_STATUSES.includes(count.status)
        : count.status === statusFilter);
    return matchesSearch && matchesWarehouse && matchesStatus;
  });

  const create = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post("/stock-counts", { warehouseId: createWarehouseId });
      setOpen(false);
      refetch();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const openDetail = (count) => {
    setDetail(count);
    setPhysicals(
      Object.fromEntries(
        (count.items || []).map((item) => [
          item.productId,
          item.physicalQuantity ?? item.systemQuantity,
        ]),
      ),
    );
    setError(null);
  };

  const submitCounts = async () => {
    setError(null);
    try {
      const { data: updated } = await api.post(
        `/stock-counts/${detail.id}/enter-counts`,
        {
          items: Object.entries(physicals).map(
            ([productId, physicalQuantity]) => ({
              productId,
              physicalQuantity: Number(physicalQuantity),
            }),
          ),
        },
      );
      setDetail(updated);
      refetch();
    } catch (err) {
      setError(err);
    }
  };

  const approve = async () => {
    setError(null);
    try {
      const { data: result } = await api.post(
        `/stock-counts/${detail.id}/approve`,
      );
      setDetail(result.count);
      refetch();
    } catch (err) {
      setError(err);
    }
  };

  const updatePhysical = (productId, value) => {
    setPhysicals((current) => ({ ...current, [productId]: value }));
  };

  const latestAuditDate = metrics.completed
    ? new Date(metrics.completed.updatedAt).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "—";

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-lg text-lime-300 shadow-sm">
          ▤
        </span>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
              Stock Counts
            </h1>
            <span className="rounded-full border border-lime-200 bg-lime-50 px-2 py-0.5 text-[10px] font-semibold text-lime-800">
              Audit Cycle
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-500 sm:text-sm">
            Compare recorded inventory with physical stock on hand.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <CountMetric
          label="Active Stock Counts"
          value={loading ? "—" : metrics.activeCounts}
          note={`${metrics.pendingDrafts} draft${metrics.pendingDrafts === 1 ? "" : "s"} open`}
          icon="▤"
        />
        <CountMetric
          label="Total SKUs Audited"
          value={loading ? "—" : metrics.uniqueProducts.toLocaleString()}
          note="Unique products in count sheets"
          icon="▦"
        />
        <CountMetric
          label="Discrepancies Found"
          value={loading ? "—" : metrics.discrepancies.toLocaleString()}
          note={`${metrics.varianceRate}% of entered counts differ`}
          icon="△"
          accent={metrics.discrepancies === 0}
        />
        <CountMetric
          label="Last Completed Audit"
          value={loading ? "—" : latestAuditDate}
          note={metrics.completed?.warehouse?.name || "No completed audits"}
          icon="✓"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-gray-100 p-3 sm:p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="grid min-w-0 gap-2 sm:grid-cols-2 xl:flex">
            <div className="flex w-full overflow-hidden rounded-full border border-gray-200 bg-gray-50 shadow-sm sm:col-span-2 xl:w-64">
              <span
                className="flex w-10 shrink-0 items-center justify-center border-r border-gray-200 text-sm text-gray-500"
                aria-hidden="true"
              >
                ⌕
              </span>
              <input
                className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-xs text-gray-900 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-brand-500"
                placeholder="Search by count #..."
                aria-label="Search stock counts"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <select
              className="input sm:w-44"
              value={warehouseId}
              onChange={(event) => setWarehouseId(event.target.value)}
              aria-label="Filter stock counts by warehouse"
            >
              <option value="">All Warehouses</option>
              {warehouseRows.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </select>
            <div
              className="flex items-center gap-1 rounded-full border border-gray-200 bg-gray-100 p-1 sm:col-span-2 xl:col-span-1"
              role="group"
              aria-label="Filter by count status"
            >
              {[
                ["ALL", "All"],
                ["DRAFT", "Draft"],
                ["IN_PROGRESS", "In Progress"],
                ["COMPLETED", "Completed"],
              ].map(([value, label]) => {
                const active = statusFilter === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    className={`flex-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                      active
                        ? "bg-gray-950 text-white shadow-sm"
                        : "text-gray-600 hover:text-gray-950"
                    }`}
                    onClick={() => setStatusFilter(value)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          <PermissionGate permission="STOCK_ADJUST">
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-full bg-lime-300 px-4 py-2 text-sm font-semibold text-gray-950 shadow-sm transition-colors hover:bg-lime-400 focus:outline-none focus:ring-2 focus:ring-lime-300 focus:ring-offset-2"
              onClick={() => {
                setOpen(true);
                setCreateWarehouseId("");
                setError(null);
              }}
            >
              <span className="mr-1.5 text-base leading-none">+</span>
              New Stock Count
            </button>
          </PermissionGate>
        </div>

        <ErrorMessage error={error} />

        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">
              Stock counts could not be loaded.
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
            Loading stock counts...
          </div>
        ) : filteredCounts.length ? (
          <>
            <div className="border-b border-gray-100 px-4 py-2 text-[11px] text-gray-400">
              Showing {filteredCounts.length} of {counts.length} stock counts
            </div>
            <div className="min-h-[280px] overflow-x-auto">
              <table className="table min-w-[720px]">
                <thead>
                  <tr>
                    <th>Count #</th>
                    <th>Warehouse</th>
                    <th>Items</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCounts.map((count) => (
                    <tr
                      key={count.id}
                      className="cursor-pointer"
                      onClick={() => openDetail(count)}
                    >
                      <td>
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-lime-400" />
                          <span className="font-mono text-xs font-semibold text-gray-800">
                            {count.countNumber}
                          </span>
                        </div>
                      </td>
                      <td className="text-xs font-medium text-gray-700">
                        {count.warehouse?.name || "-"}
                      </td>
                      <td className="text-sm font-medium text-gray-700">
                        {count.items?.length || 0}
                      </td>
                      <td>
                        <StatusBadge status={count.status} />
                      </td>
                      <td>
                        <div className="flex justify-end gap-2">
                          <CountAction
                            className="rounded-full bg-gray-950 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-gray-800"
                            onClick={() => openDetail(count)}
                          >
                            {count.status === "COMPLETED"
                              ? "View Sheet"
                              : "Resume Count"}
                          </CountAction>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="flex min-h-[280px] flex-col items-center justify-center px-6 py-10 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-lg text-gray-500">
              ▤
            </span>
            <h2 className="mt-3 text-sm font-semibold text-gray-900">
              No stock counts found
            </h2>
            <p className="mt-1 max-w-sm text-xs text-gray-500">
              {query || warehouseId || statusFilter !== "ALL"
                ? "Try changing your search or filters."
                : "Start an inventory audit to compare physical quantities with recorded stock."}
            </p>
            {!query && !warehouseId && statusFilter === "ALL" && (
              <PermissionGate permission="STOCK_ADJUST">
                <button
                  type="button"
                  className="mt-4 rounded-full bg-lime-300 px-4 py-2 text-xs font-semibold text-gray-950 hover:bg-lime-400"
                  onClick={() => {
                    setOpen(true);
                    setCreateWarehouseId("");
                    setError(null);
                  }}
                >
                  + New Stock Count
                </button>
              </PermissionGate>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-[11px] text-gray-500 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-lime-400 align-middle" />
          Count sheets snapshot system quantities for comparison
        </span>
        <span>
          {loading
            ? "Loading audit summary..."
            : `Showing ${filteredCounts.length} of ${counts.length} records`}
        </span>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New Stock Count"
      >
        <ErrorMessage error={error} />
        <form onSubmit={create} className="space-y-3">
          <div>
            <label className="label">Warehouse *</label>
            <select
              className="input"
              required
              value={createWarehouseId}
              onChange={(event) => setCreateWarehouseId(event.target.value)}
            >
              <option value="">-- select --</option>
              {warehouseRows.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-gray-400">
            This snapshots the current system quantity for every product in
            this warehouse.
          </p>
          <div className="flex justify-end gap-2 border-t pt-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Creating..." : "Create Count"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={`Stock Count ${detail?.countNumber || ""}`}
        wide
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={detail.status} />
              <span className="text-xs text-gray-500">
                {detail.warehouse?.name || ""}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="table min-w-[560px]">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>System Qty</th>
                    <th>Physical Qty</th>
                    <th>Difference</th>
                  </tr>
                </thead>
                <tbody>
                  {(detail.items || []).map((item) => {
                    const difference =
                      item.difference ??
                      Number(
                        physicals[item.productId] ?? item.systemQuantity,
                      ) -
                        item.systemQuantity;
                    return (
                      <tr key={item.id}>
                        <td>
                          <div className="font-medium text-gray-800">
                            {item.product?.name || "-"}
                          </div>
                          <div className="text-[11px] text-gray-400">
                            {item.product?.sku || ""}
                          </div>
                        </td>
                        <td>{item.systemQuantity}</td>
                        <td>
                          <input
                            className="input w-24 !py-1"
                            type="number"
                            disabled={detail.status === "COMPLETED"}
                            value={physicals[item.productId] ?? ""}
                            onChange={(event) =>
                              updatePhysical(item.productId, event.target.value)
                            }
                          />
                        </td>
                        <td
                          className={`font-semibold ${
                            difference > 0
                              ? "text-emerald-700"
                              : difference < 0
                                ? "text-red-600"
                                : "text-gray-600"
                          }`}
                        >
                          {difference > 0 ? "+" : ""}
                          {difference}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {detail.status !== "COMPLETED" && (
              <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={submitCounts}
                >
                  Save Physical Counts
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={approve}
                >
                  Approve &amp; Generate Adjustment
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
