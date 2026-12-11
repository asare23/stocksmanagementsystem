import { useMemo, useState } from "react";
import api from "../api/client";
import { useApi } from "../api/useApi";
import DataTable from "../components/DataTable";
import Modal from "../components/Modal";
import ErrorMessage from "../components/ErrorMessage";
import StatusBadge from "../components/StatusBadge";
import PermissionGate from "../components/PermissionGate";

const ORDER_STATUSES = [
  "DRAFT",
  "PENDING_APPROVAL",
  "SUBMITTED",
  "APPROVED",
  "PARTIALLY_RECEIVED",
  "FULLY_RECEIVED",
  "CANCELLED",
  "CLOSED",
];
const COMMITTED_STATUSES = [
  "SUBMITTED",
  "APPROVED",
  "PARTIALLY_RECEIVED",
  "FULLY_RECEIVED",
];
const INBOUND_STATUSES = ["APPROVED", "PARTIALLY_RECEIVED"];

const number = (value) => Number(value || 0).toLocaleString();
const money = (value) =>
  `GHS ${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function PurchaseMetric({ label, value, note, icon, accent = false }) {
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

function LineItemsEditor({ products, items, setItems }) {
  const addRow = () =>
    setItems([...items, { productId: "", quantity: 1, unitCost: 0 }]);
  const updateRow = (index, patch) =>
    setItems(
      items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
    );
  const removeRow = (index) =>
    setItems(items.filter((_, itemIndex) => itemIndex !== index));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-gray-800">Order items</h4>
        <span className="text-xs text-gray-400">{items.length} lines</span>
      </div>
      {items.map((item, index) => (
        <div
          key={index}
          className="grid grid-cols-12 items-end gap-2 rounded-lg border border-gray-100 bg-gray-50/70 p-3"
        >
          <div className="col-span-12 sm:col-span-6">
            <label className="label">Product</label>
            <select
              className="input"
              value={item.productId}
              onChange={(event) =>
                updateRow(index, { productId: event.target.value })
              }
              required
            >
              <option value="">-- select product --</option>
              {(products?.data || []).map((product) => (
                <option key={product.id} value={product.id}>
                  {product.sku} — {product.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-5 sm:col-span-2">
            <label className="label">Qty</label>
            <input
              className="input"
              type="number"
              min="1"
              value={item.quantity}
              onChange={(event) =>
                updateRow(index, { quantity: Number(event.target.value) })
              }
              required
            />
          </div>
          <div className="col-span-5 sm:col-span-3">
            <label className="label">Unit Cost</label>
            <input
              className="input"
              type="number"
              min="0"
              step="any"
              value={item.unitCost}
              onChange={(event) =>
                updateRow(index, { unitCost: Number(event.target.value) })
              }
              required
            />
          </div>
          <button
            type="button"
            className="btn-secondary col-span-2 !px-2 sm:col-span-1"
            onClick={() => removeRow(index)}
            aria-label={`Remove order line ${index + 1}`}
            disabled={items.length === 1}
          >
            &times;
          </button>
        </div>
      ))}
      <button type="button" className="btn-secondary text-xs" onClick={addRow}>
        + Add line
      </button>
    </div>
  );
}

export default function PurchaseOrders() {
  const {
    data,
    loading,
    error: loadError,
    refetch,
  } = useApi("/purchase-orders");
  const { data: suppliers } = useApi("/suppliers");
  const { data: warehouses } = useApi("/warehouses");
  const { data: products } = useApi("/products", {
    params: { pageSize: 500 },
  });

  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("");
  const [supplierFilter, setSupplierFilter] = useState("");
  const [form, setForm] = useState({
    supplierId: "",
    warehouseId: "",
    notes: "",
  });
  const [items, setItems] = useState([
    { productId: "", quantity: 1, unitCost: 0 },
  ]);

  const rows = data?.data || [];
  const supplierRows = suppliers?.data || [];
  const warehouseRows = warehouses?.data || [];

  const metrics = useMemo(() => {
    const committed = rows.filter((order) =>
      COMMITTED_STATUSES.includes(order.status),
    );
    const expectedInbounds = rows.filter((order) =>
      INBOUND_STATUSES.includes(order.status),
    );
    const outstandingUnits = expectedInbounds.reduce(
      (sum, order) =>
        sum +
        (order.items || []).reduce(
          (itemSum, item) =>
            itemSum +
            Math.max(
              0,
              Number(item.quantityOrdered || 0) -
                Number(item.quantityReceived || 0),
            ),
          0,
        ),
      0,
    );
    const drafts = rows.filter((order) => order.status === "DRAFT").length;
    const pending = rows.filter(
      (order) => order.status === "PENDING_APPROVAL",
    ).length;
    return {
      committedValue: committed.reduce(
        (sum, order) => sum + Number(order.totalAmount || 0),
        0,
      ),
      expectedInboundCount: expectedInbounds.length,
      outstandingUnits,
      drafts,
      pending,
    };
  }, [rows]);

  const filteredRows = rows.filter((order) => {
    const normalizedQuery = query.trim().toLowerCase();
    const matchesSearch =
      !normalizedQuery ||
      [
        order.poNumber,
        order.supplier?.name,
        order.warehouse?.name,
        order.status,
        order.notes,
        ...(order.items || []).flatMap((item) => [
          item.product?.sku,
          item.product?.name,
        ]),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedQuery));
    const matchesStatus = !statusFilter || order.status === statusFilter;
    const matchesWarehouse =
      !warehouseFilter || order.warehouseId === warehouseFilter;
    const matchesSupplier =
      !supplierFilter || order.supplierId === supplierFilter;
    return (
      matchesSearch && matchesStatus && matchesWarehouse && matchesSupplier
    );
  });

  const openCreate = () => {
    setForm({ supplierId: "", warehouseId: "", notes: "" });
    setItems([{ productId: "", quantity: 1, unitCost: 0 }]);
    setError(null);
    setOpen(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post("/purchase-orders", {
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

  const doAction = async (order, action) => {
    setError(null);
    try {
      const { data: updated } = await api.post(
        `/purchase-orders/${order.id}/${action}`,
      );
      setDetail(updated);
      refetch();
    } catch (err) {
      setError(err);
    }
  };

  const exportOrders = () => {
    const escape = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
      [
        "PO #",
        "Supplier",
        "Warehouse",
        "Order Date",
        "Items",
        "Total GHS",
        "Status",
      ],
      ...filteredRows.map((order) => [
        order.poNumber,
        order.supplier?.name,
        order.warehouse?.name,
        order.orderDate,
        order.items?.length || 0,
        order.totalAmount,
        order.status,
      ]),
    ]
      .map((row) => row.map(escape).join(","))
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "purchase-orders.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const showDetail = (order) => {
    setDetail(order);
    setError(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-lg text-lime-300 shadow-sm">
          ▱
        </span>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
              Purchase Orders
            </h1>
            <span className="rounded-full border border-lime-200 bg-lime-50 px-2 py-0.5 text-[10px] font-semibold text-lime-800">
              Procurement
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-500 sm:text-sm">
            Track supplier orders, approvals and incoming stock.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <PurchaseMetric
          label="Total Purchase Orders"
          value={loading ? "—" : rows.length.toLocaleString()}
          note="All supplier orders"
          icon="▤"
        />
        <PurchaseMetric
          label="Committed Value"
          value={loading ? "—" : money(metrics.committedValue)}
          note="Submitted and approved orders"
          icon="GH"
          accent
        />
        <PurchaseMetric
          label="Expected Inbounds"
          value={loading ? "—" : metrics.expectedInboundCount}
          note={`${number(metrics.outstandingUnits)} units outstanding`}
          icon="⇣"
        />
        <PurchaseMetric
          label="Pending Approvals / Drafts"
          value={loading ? "—" : metrics.pending + metrics.drafts}
          note={`${metrics.pending} pending · ${metrics.drafts} drafts`}
          icon="◷"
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
                placeholder="Search PO #, supplier or SKU..."
                aria-label="Search purchase orders"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <select
              className="input sm:w-44"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="Filter purchase orders by status"
            >
              <option value="">Status: All Orders</option>
              {ORDER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status.replace(/_/g, " ")}
                </option>
              ))}
            </select>
            <select
              className="input sm:w-48"
              value={warehouseFilter}
              onChange={(event) => setWarehouseFilter(event.target.value)}
              aria-label="Filter purchase orders by warehouse"
            >
              <option value="">All Warehouses</option>
              {warehouseRows.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </select>
            <select
              className="input sm:w-44"
              value={supplierFilter}
              onChange={(event) => setSupplierFilter(event.target.value)}
              aria-label="Filter purchase orders by supplier"
            >
              <option value="">All Suppliers</option>
              {supplierRows.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button
              type="button"
              className="btn-secondary text-xs"
              onClick={() => {
                setQuery("");
                setStatusFilter("");
                setWarehouseFilter("");
                setSupplierFilter("");
              }}
            >
              Reset
            </button>
            <button
              type="button"
              className="btn-secondary text-xs"
              onClick={exportOrders}
              disabled={!filteredRows.length}
            >
              ↓ Export POs
            </button>
            <PermissionGate permission="PURCHASE_CREATE">
              <button
                type="button"
                className="inline-flex items-center justify-center rounded-full bg-lime-300 px-2 py-1 text-sm font-semibold text-gray-950 shadow-sm transition-colors hover:bg-lime-400 focus:outline-none focus:ring-2 focus:ring-lime-300 focus:ring-offset-2"
                onClick={openCreate}
              >
                <span className="mr-1.5 text-base leading-none">+</span>
                New Purchase Order
              </button>
            </PermissionGate>
          </div>
        </div>

        <ErrorMessage error={error} />

        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">
              Purchase orders could not be loaded.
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
            Loading purchase orders...
          </div>
        ) : filteredRows.length ? (
          <>
            <div className="border-b border-gray-100 px-4 py-2 text-[11px] text-gray-400">
              Showing {filteredRows.length} of {rows.length} purchase orders
              <span className="hidden sm:inline">
                {" "}
                · Committed value {money(metrics.committedValue)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="table min-w-[900px]">
                <thead>
                  <tr>
                    <th>PO #</th>
                    <th>Supplier</th>
                    <th>Warehouse</th>
                    <th>Order Date</th>
                    <th>Items</th>
                    <th>Total (GHS)</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((order) => (
                    <tr
                      key={order.id}
                      className="cursor-pointer"
                      onClick={() => showDetail(order)}
                    >
                      <td>
                        <span className="rounded-md bg-gray-100 px-2 py-1 font-mono text-xs font-semibold text-gray-700">
                          {order.poNumber}
                        </span>
                      </td>
                      <td>
                        <div className="font-semibold text-gray-900">
                          {order.supplier?.name || "-"}
                        </div>
                        {order.supplier?.email && (
                          <div className="mt-0.5 text-[11px] text-gray-400">
                            {order.supplier.email}
                          </div>
                        )}
                      </td>
                      <td className="text-xs text-gray-600">
                        {order.warehouse?.name || "-"}
                      </td>
                      <td className="text-xs text-gray-600">
                        {new Date(order.orderDate).toLocaleDateString()}
                      </td>
                      <td>
                        <span className="font-semibold text-gray-800">
                          {order.items?.length || 0}
                        </span>
                        <span className="ml-1 text-[11px] text-gray-400">
                          lines
                        </span>
                      </td>
                      <td className="font-semibold text-gray-900">
                        {Number(order.totalAmount || 0).toLocaleString(
                          undefined,
                          {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          },
                        )}
                      </td>
                      <td>
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          className="rounded-full border border-gray-200 px-3 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
                          onClick={(event) => {
                            event.stopPropagation();
                            showDetail(order);
                          }}
                        >
                          View PO
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="flex min-h-56 flex-col items-center justify-center px-6 py-10 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-lg text-gray-500">
              ▤
            </span>
            <h2 className="mt-3 text-sm font-semibold text-gray-900">
              No purchase orders found
            </h2>
            <p className="mt-1 max-w-sm text-xs text-gray-500">
              {query || statusFilter || warehouseFilter || supplierFilter
                ? "Try changing your search or filters."
                : "Create a purchase order to start tracking an incoming supplier delivery."}
            </p>
            {!query && !statusFilter && !warehouseFilter && !supplierFilter && (
              <PermissionGate permission="PURCHASE_CREATE">
                <button
                  type="button"
                  className="mt-4 rounded-full bg-lime-300 px-4 py-2 text-xs font-semibold text-gray-950 hover:bg-lime-400"
                  onClick={openCreate}
                >
                  + New Purchase Order
                </button>
              </PermissionGate>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-[11px] text-gray-500 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-lime-400 align-middle" />
          Purchase orders link suppliers, products and warehouse destinations
        </span>
        <span>{metrics.expectedInboundCount} orders expected inbound</span>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New Purchase Order"
        wide
      >
        <ErrorMessage error={error} />
        <form onSubmit={submit} className="space-y-4">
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
          <LineItemsEditor
            products={products}
            items={items}
            setItems={setItems}
          />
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
          <div className="flex justify-end gap-2 border-t pt-3">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Saving..." : "Create PO (Draft)"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={`Purchase Order ${detail?.poNumber || ""}`}
        wide
      >
        {detail && (
          <div className="space-y-4">
            <ErrorMessage error={error} />
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <StatusBadge status={detail.status} />
              <span className="text-gray-500">
                {detail.supplier?.name} — {detail.warehouse?.name}
              </span>
              <span className="ml-auto font-semibold text-gray-800">
                {money(detail.totalAmount)}
              </span>
            </div>
            <DataTable
              rows={detail.items || []}
              columns={[
                {
                  key: "product",
                  header: "Product",
                  render: (row) => (
                    <div>
                      <div>{row.product?.name}</div>
                      <div className="text-xs text-gray-400">
                        {row.product?.sku}
                      </div>
                    </div>
                  ),
                },
                { key: "quantityOrdered", header: "Ordered" },
                { key: "quantityReceived", header: "Received" },
                {
                  key: "unitCost",
                  header: "Unit Cost",
                  render: (row) => money(row.unitCost),
                },
                {
                  key: "lineTotal",
                  header: "Line Total",
                  render: (row) => money(row.lineTotal),
                },
              ]}
            />
            <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
              {detail.status === "DRAFT" && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => doAction(detail, "submit")}
                >
                  Submit for Approval
                </button>
              )}
              <PermissionGate permission="PURCHASE_APPROVE">
                {detail.status === "PENDING_APPROVAL" && (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => doAction(detail, "approve")}
                  >
                    Approve
                  </button>
                )}
                {["DRAFT", "PENDING_APPROVAL", "APPROVED"].includes(
                  detail.status,
                ) && (
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => doAction(detail, "cancel")}
                  >
                    Cancel
                  </button>
                )}
                {detail.status === "FULLY_RECEIVED" && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => doAction(detail, "close")}
                  >
                    Close
                  </button>
                )}
              </PermissionGate>
            </div>
            <p className="text-xs text-gray-400">
              To receive stock against this PO, go to Goods Receipts → New Goods
              Receipt and select this PO.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
