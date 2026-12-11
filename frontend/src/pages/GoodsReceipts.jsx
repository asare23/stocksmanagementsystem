import { useEffect, useMemo, useState } from "react";
import api from "../api/client";
import { useApi } from "../api/useApi";
import Modal from "../components/Modal";
import ErrorMessage from "../components/ErrorMessage";
import StatusBadge from "../components/StatusBadge";
import PermissionGate from "../components/PermissionGate";

const money = (value) =>
  `GHS ${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function ReceiptMetric({ label, value, note, icon, accent = false }) {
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

function remainingForPO(po) {
  return (po.items || []).reduce(
    (sum, item) =>
      sum +
      Math.max(
        0,
        Number(item.quantityOrdered || 0) -
          Number(item.quantityReceived || 0),
      ),
    0,
  );
}

export default function GoodsReceipts() {
  const {
    data,
    loading,
    error: loadError,
    refetch,
  } = useApi("/goods-receipts");
  const { data: suppliers } = useApi("/suppliers");
  const { data: warehouses } = useApi("/warehouses");
  const { data: openPOs } = useApi("/purchase-orders", {
    params: { status: "APPROVED" },
  });
  const { data: partialPOs } = useApi("/purchase-orders", {
    params: { status: "PARTIALLY_RECEIVED" },
  });

  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [form, setForm] = useState({
    purchaseOrderId: "",
    supplierId: "",
    warehouseId: "",
  });
  const [items, setItems] = useState([]);

  const rows = data?.data || [];
  const supplierRows = suppliers?.data || [];
  const warehouseRows = warehouses?.data || [];
  const candidatePOs = [
    ...(openPOs?.data || []),
    ...(partialPOs?.data || []),
  ];

  useEffect(() => {
    const po = candidatePOs.find(
      (purchaseOrder) => purchaseOrder.id === form.purchaseOrderId,
    );
    if (!po) return;

    setForm((current) => ({
      ...current,
      supplierId: po.supplierId,
      warehouseId: po.warehouseId,
    }));
    setItems(
      (po.items || [])
        .filter(
          (item) =>
            Number(item.quantityReceived || 0) <
            Number(item.quantityOrdered || 0),
        )
        .map((item) => ({
          purchaseOrderItemId: item.id,
          productId: item.productId,
          productName: item.product?.name,
          quantityReceived:
            Number(item.quantityOrdered || 0) -
            Number(item.quantityReceived || 0),
          unitCost: Number(item.unitCost || 0),
        })),
    );
    // candidatePOs changes as its requests load; selection drives the prefill.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.purchaseOrderId]);

  const metrics = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const confirmedRows = rows.filter(
      (receipt) => receipt.status === "CONFIRMED",
    );
    const receiptsThisMonth = confirmedRows.filter((receipt) => {
      const receivedDate = new Date(receipt.receiptDate || receipt.createdAt);
      return receivedDate >= monthStart;
    });
    const unitsThisMonth = receiptsThisMonth.reduce(
      (sum, receipt) =>
        sum +
        (receipt.items || []).reduce(
          (itemSum, item) =>
            itemSum + Number(item.quantityReceived || 0),
          0,
        ),
      0,
    );
    const linkedReceiptCount = confirmedRows.filter(
      (receipt) => receipt.purchaseOrderId,
    ).length;
    const reconciliationRate = confirmedRows.length
      ? Math.round((linkedReceiptCount / confirmedRows.length) * 100)
      : null;

    return {
      receiptsThisMonth: receiptsThisMonth.length,
      unitsThisMonth,
      linkedReceiptCount,
      reconciliationRate,
    };
  }, [rows]);

  const filteredRows = rows.filter((receipt) => {
    const normalizedQuery = query.trim().toLowerCase();
    const matchesSearch =
      !normalizedQuery ||
      [
        receipt.grnNumber,
        receipt.purchaseOrder?.poNumber,
        receipt.supplier?.name,
        receipt.warehouse?.name,
        receipt.status,
        ...(receipt.items || []).flatMap((item) => [
          item.product?.sku,
          item.product?.name,
        ]),
      ]
        .filter(Boolean)
        .some((value) =>
          String(value).toLowerCase().includes(normalizedQuery),
        );
    const matchesWarehouse =
      !warehouseFilter || receipt.warehouseId === warehouseFilter;
    const matchesStatus = !statusFilter || receipt.status === statusFilter;
    return matchesSearch && matchesWarehouse && matchesStatus;
  });

  const openCreate = (purchaseOrder) => {
    setForm({
      purchaseOrderId: purchaseOrder?.id || "",
      supplierId: purchaseOrder?.supplierId || "",
      warehouseId: purchaseOrder?.warehouseId || "",
    });
    setItems([]);
    setError(null);
    setOpen(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post("/goods-receipts", {
        ...form,
        purchaseOrderId: form.purchaseOrderId || undefined,
        items,
      });
      setOpen(false);
      refetch();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const confirm = async (receipt) => {
    setError(null);
    try {
      await api.post(`/goods-receipts/${receipt.id}/confirm`);
      refetch();
    } catch (err) {
      setError(err);
    }
  };

  const updateReceiptItem = (index, patch) => {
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
          ▤
        </span>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
              Goods Receipts
            </h1>
            <span className="rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
              GRNs
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-500 sm:text-sm">
            Record supplier deliveries and post received stock to inventory.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <ReceiptMetric
          label="Total GRNs"
          value={loading ? "—" : rows.length.toLocaleString()}
          note={`${metrics.receiptsThisMonth} confirmed this month`}
          icon="▤"
        />
        <ReceiptMetric
          label="Pending POs Awaiting Receipt"
          value={candidatePOs.length}
          note="Approved or partially received"
          icon="◷"
          accent
        />
        <ReceiptMetric
          label="Units Received This Month"
          value={loading ? "—" : metrics.unitsThisMonth.toLocaleString()}
          note={`${metrics.receiptsThisMonth} confirmed receipts`}
          icon="⇣"
        />
        <ReceiptMetric
          label="GRN Reconciliation Rate"
          value={
            metrics.reconciliationRate === null
              ? "—"
              : `${metrics.reconciliationRate}%`
          }
          note={
            metrics.reconciliationRate === null
              ? "No confirmed receipts yet"
              : `${metrics.linkedReceiptCount} linked to purchase orders`
          }
          icon="✓"
          accent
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
                placeholder="Search by GRN #, PO # or supplier..."
                aria-label="Search goods receipts"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <select
              className="input sm:w-48"
              value={warehouseFilter}
              onChange={(event) => setWarehouseFilter(event.target.value)}
              aria-label="Filter goods receipts by warehouse"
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
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="Filter goods receipts by status"
            >
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
          <PermissionGate permission="STOCK_RECEIVE">
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-full bg-lime-300 px-4 py-2 text-sm font-semibold text-gray-950 shadow-sm transition-colors hover:bg-lime-400 focus:outline-none focus:ring-2 focus:ring-lime-300 focus:ring-offset-2"
              onClick={() => openCreate()}
            >
              <span className="mr-1.5 text-base leading-none">+</span>
              New Goods Receipt
            </button>
          </PermissionGate>
        </div>

        <ErrorMessage error={error} />

        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">
              Goods receipts could not be loaded.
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
            Loading goods receipts...
          </div>
        ) : (
          <div className="grid gap-4 p-3 sm:p-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(250px,0.9fr)]">
            <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-gray-900">
                    Goods Receipt Records
                  </h2>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
                    {filteredRows.length}
                  </span>
                </div>
                <span className="text-[11px] text-gray-400">
                  Showing {filteredRows.length} of {rows.length}
                </span>
              </div>
              {filteredRows.length ? (
                <div className="overflow-x-auto">
                  <table className="table min-w-[790px]">
                    <thead>
                      <tr>
                        <th>GRN #</th>
                        <th>Supplier</th>
                        <th>Warehouse</th>
                        <th>Purchase Order</th>
                        <th>Units</th>
                        <th>Date</th>
                        <th>Status</th>
                        <th className="text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRows.map((receipt) => {
                        const units = (receipt.items || []).reduce(
                          (sum, item) =>
                            sum + Number(item.quantityReceived || 0),
                          0,
                        );
                        return (
                          <tr key={receipt.id}>
                            <td>
                              <span className="rounded-md bg-gray-100 px-2 py-1 font-mono text-xs font-semibold text-gray-700">
                                {receipt.grnNumber}
                              </span>
                            </td>
                            <td className="text-xs font-semibold text-gray-800">
                              {receipt.supplier?.name || "-"}
                            </td>
                            <td className="text-xs text-gray-600">
                              {receipt.warehouse?.name || "-"}
                            </td>
                            <td className="text-xs text-gray-600">
                              {receipt.purchaseOrder?.poNumber || (
                                <span className="text-gray-400">
                                  Standalone
                                </span>
                              )}
                            </td>
                            <td className="font-semibold text-gray-800">
                              {units.toLocaleString()}
                            </td>
                            <td className="text-xs text-gray-500">
                              {new Date(
                                receipt.receiptDate || receipt.createdAt,
                              ).toLocaleDateString()}
                            </td>
                            <td>
                              <StatusBadge status={receipt.status} />
                            </td>
                            <td className="text-right">
                              {receipt.status === "DRAFT" && (
                                <PermissionGate permission="STOCK_RECEIVE">
                                  <button
                                    type="button"
                                    className="rounded-full bg-lime-300 px-3 py-1.5 text-[11px] font-semibold text-gray-950 hover:bg-lime-400"
                                    onClick={() => confirm(receipt)}
                                  >
                                    Confirm
                                  </button>
                                </PermissionGate>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex min-h-52 flex-col items-center justify-center px-6 py-8 text-center">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-lg text-gray-500">
                    ▤
                  </span>
                  <h3 className="mt-3 text-sm font-semibold text-gray-900">
                    No records found
                  </h3>
                  <p className="mt-1 max-w-sm text-xs text-gray-500">
                    {query || warehouseFilter || statusFilter
                      ? "Try changing your search or filters."
                      : "Create a Goods Receipt from an issued Purchase Order to log inbound stock."}
                  </p>
                  {!query && !warehouseFilter && !statusFilter && (
                    <PermissionGate permission="STOCK_RECEIVE">
                      <button
                        type="button"
                        className="mt-4 rounded-full bg-gray-950 px-4 py-2 text-xs font-semibold text-white hover:bg-gray-800"
                        onClick={() => openCreate()}
                      >
                        + Create Goods Receipt
                      </button>
                    </PermissionGate>
                  )}
                </div>
              )}
            </section>

            <aside className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
                <h2 className="text-sm font-semibold text-gray-900">
                  Ready for Receiving
                </h2>
                <span className="rounded-full bg-lime-100 px-2 py-0.5 text-[10px] font-semibold text-lime-800">
                  {candidatePOs.length} open PO
                  {candidatePOs.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="space-y-2 p-3">
                {candidatePOs.length ? (
                  candidatePOs.slice(0, 4).map((purchaseOrder) => (
                    <div
                      key={purchaseOrder.id}
                      className="rounded-lg border border-gray-100 bg-gray-50 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-gray-800">
                          {purchaseOrder.poNumber}
                        </span>
                        <StatusBadge status={purchaseOrder.status} />
                      </div>
                      <p className="mt-2 truncate text-xs font-medium text-gray-800">
                        {purchaseOrder.supplier?.name || "Supplier"}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-gray-500">
                        {purchaseOrder.warehouse?.name || "Warehouse"} ·{" "}
                        {purchaseOrder.items?.length || 0} lines ·{" "}
                        {remainingForPO(purchaseOrder).toLocaleString()} units
                      </p>
                      <div className="mt-3 flex items-center justify-between border-t border-gray-200 pt-2">
                        <span className="text-xs font-semibold text-gray-800">
                          {money(purchaseOrder.totalAmount)}
                        </span>
                        <PermissionGate permission="STOCK_RECEIVE">
                          <button
                            type="button"
                            className="rounded-full bg-lime-300 px-3 py-1 text-[11px] font-semibold text-gray-950 hover:bg-lime-400"
                            onClick={() => openCreate(purchaseOrder)}
                          >
                            Receive →
                          </button>
                        </PermissionGate>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-xs text-gray-400">
                    No approved purchase orders are waiting for receipt.
                  </div>
                )}
              </div>
              {candidatePOs.length > 4 && (
                <p className="border-t border-gray-100 px-4 py-2 text-center text-[11px] text-gray-500">
                  {candidatePOs.length - 4} more open purchase orders
                </p>
              )}
            </aside>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-[11px] text-gray-500 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-lime-400 align-middle" />
          Stock is added to inventory only after a receipt is confirmed
        </span>
        <span>
          {warehouseFilter
            ? warehouseRows.find(
                (warehouse) => warehouse.id === warehouseFilter,
              )?.name || "Selected warehouse"
            : "All warehouses"}
        </span>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New Goods Receipt"
        wide
      >
        <ErrorMessage error={error} />
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label">Against Purchase Order (optional)</label>
            <select
              className="input"
              value={form.purchaseOrderId}
              onChange={(event) =>
                setForm({ ...form, purchaseOrderId: event.target.value })
              }
            >
              <option value="">-- standalone receipt --</option>
              {candidatePOs.map((purchaseOrder) => (
                <option key={purchaseOrder.id} value={purchaseOrder.id}>
                  {purchaseOrder.poNumber} — {purchaseOrder.supplier?.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                {supplierRows.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </select>
            </div>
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
          </div>

          {items.length > 0 ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="label mb-0">Items being received</label>
                <span className="text-xs text-gray-400">
                  {items.length} lines
                </span>
              </div>
              <div className="space-y-2">
                {items.map((item, index) => (
                  <div
                    key={item.purchaseOrderItemId || item.productId}
                    className="grid grid-cols-12 items-end gap-2 rounded-lg border border-gray-100 bg-gray-50/70 p-3 text-sm"
                  >
                    <div className="col-span-12 sm:col-span-5">
                      <span className="font-medium text-gray-800">
                        {item.productName}
                      </span>
                    </div>
                    <div className="col-span-5 sm:col-span-3">
                      <label className="label">Qty received</label>
                      <input
                        className="input"
                        type="number"
                        min="1"
                        value={item.quantityReceived}
                        onChange={(event) =>
                          updateReceiptItem(index, {
                            quantityReceived: Number(event.target.value),
                          })
                        }
                        required
                      />
                    </div>
                    <div className="col-span-7 sm:col-span-4">
                      <label className="label">Unit cost</label>
                      <input
                        className="input"
                        type="number"
                        min="0"
                        step="any"
                        value={item.unitCost}
                        onChange={(event) =>
                          updateReceiptItem(index, {
                            unitCost: Number(event.target.value),
                          })
                        }
                        required
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Select an approved purchase order above to prefill items. Standalone
              receipts require item details and cannot be submitted from this
              form yet.
            </p>
          )}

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
              disabled={saving || !items.length}
            >
              {saving ? "Saving..." : "Create Receipt (Draft)"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
