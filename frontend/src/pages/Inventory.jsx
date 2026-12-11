import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApi } from "../api/useApi";
import DataTable from "../components/DataTable";
import Modal from "../components/Modal";
import PermissionGate from "../components/PermissionGate";

const number = (value) => Number(value || 0).toLocaleString();

const money = (value) =>
  `GHS ${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function InventoryMetric({ label, value, note, icon, tone = "slate" }) {
  const tones = {
    slate: "bg-gray-100 text-gray-500",
    lime: "bg-lime-100 text-lime-700",
    amber: "bg-amber-100 text-amber-700",
  };

  return (
    <div className="card flex min-h-[108px] items-start justify-between p-4">
      <div className="min-w-0">
        <p className="text-xs font-medium text-gray-500">{label}</p>
        <p className="mt-2 truncate text-xl font-bold text-gray-950">
          {value}
        </p>
        <p className="mt-1 truncate text-[11px] text-gray-400">{note}</p>
      </div>
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm ${tones[tone]}`}
      >
        {icon}
      </span>
    </div>
  );
}

export default function Inventory() {
  const navigate = useNavigate();
  const { data: warehouses } = useApi("/warehouses");
  const [warehouseId, setWarehouseId] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [q, setQ] = useState("");
  const { data, loading, error, refetch } = useApi("/inventory", {
    params: {
      warehouseId: warehouseId || undefined,
      lowStockOnly: lowStockOnly || undefined,
    },
  });

  const [ledgerProduct, setLedgerProduct] = useState(null);
  const { data: movements, loading: movementsLoading } = useApi(
    ledgerProduct ? `/inventory/${ledgerProduct.id}/movements` : null,
    { skip: !ledgerProduct },
  );

  const rows = data?.data || [];

  const categories = useMemo(
    () =>
      [
        ...new Set(
          rows
            .map((row) => row.product?.category?.name)
            .filter(Boolean),
        ),
      ].sort(),
    [rows],
  );

  const filteredRows = rows.filter((row) => {
    const normalizedQuery = q.trim().toLowerCase();
    const searchable = [
      row.product?.sku,
      row.product?.name,
      row.product?.category?.name,
      row.warehouse?.name,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(normalizedQuery));
    const categoryMatches =
      !categoryFilter ||
      row.product?.category?.name === categoryFilter;
    return (!normalizedQuery || searchable) && categoryMatches;
  });

  const metrics = useMemo(() => {
    const inventoryValue = rows.reduce(
      (sum, row) =>
        sum +
        Number(row.quantityOnHand || 0) *
          Number(row.product?.costPrice || 0),
      0,
    );
    const available = rows.reduce(
      (sum, row) =>
        sum +
        Math.max(
          0,
          Number(row.quantityOnHand || 0) -
            Number(row.quantityReserved || 0),
        ),
      0,
    );
    const lowStock = rows.filter((row) => {
      const quantity = Number(row.quantityOnHand || 0);
      const reorder = Number(row.product?.reorderLevel || 0);
      return reorder > 0 && quantity <= reorder;
    }).length;
    const reserved = rows.reduce(
      (sum, row) => sum + Number(row.quantityReserved || 0),
      0,
    );
    return { inventoryValue, available, lowStock, reserved };
  }, [rows]);

  const exportLedger = () => {
    const escape = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
      [
        "SKU",
        "Product",
        "Category",
        "Warehouse",
        "On Hand",
        "Reserved",
        "Available",
        "Reorder Level",
        "Unit Cost",
        "Total Value",
      ],
      ...filteredRows.map((row) => {
        const onHand = Number(row.quantityOnHand || 0);
        const reserved = Number(row.quantityReserved || 0);
        const cost = Number(row.product?.costPrice || 0);
        return [
          row.product?.sku,
          row.product?.name,
          row.product?.category?.name,
          row.warehouse?.name,
          onHand,
          reserved,
          onHand - reserved,
          row.product?.reorderLevel,
          cost,
          onHand * cost,
        ];
      }),
    ]
      .map((row) => row.map(escape).join(","))
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "inventory.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-lime-300 shadow-sm"
            aria-label="Stock levels"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3.5 5.5h17v13h-17z" />
              <path d="M7 8.5h10M7 12h10M7 15.5h6" />
            </svg>
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime-700">
              Inventory
            </p>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
              Stock Levels &amp; Valuation
            </h1>
            <p className="mt-1 text-xs text-gray-500 sm:text-sm">
              Real-time inventory levels, buffers, stock and valuation.
            </p>
          </div>
        </div>
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-lime-200 bg-lime-50 px-3 py-1.5 text-xs font-medium text-lime-800">
          <span className="h-2 w-2 rounded-full bg-lime-500" />
          Live inventory
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <InventoryMetric
          label="Total Inventory Value"
          value={loading ? "—" : money(metrics.inventoryValue)}
          note="Valuation at cost"
          icon="GH"
          tone="lime"
        />
        <InventoryMetric
          label="Available Stock Units"
          value={loading ? "—" : number(metrics.available)}
          note={`${rows.length} inventory locations`}
          icon="▦"
        />
        <InventoryMetric
          label="Low Stock Warnings"
          value={loading ? "—" : number(metrics.lowStock)}
          note={metrics.lowStock ? "Needs restock attention" : "All stock healthy"}
          icon="△"
          tone="amber"
        />
        <InventoryMetric
          label="Reserved / On Hold"
          value={loading ? "—" : number(metrics.reserved)}
          note="Committed stock"
          icon="◇"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-gray-100 p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex w-full overflow-hidden rounded-md border border-gray-300 bg-white shadow-sm xl:max-w-md">
            <span
              className="flex w-10 shrink-0 items-center justify-center border-r border-gray-200 bg-gray-50 text-base text-gray-500"
              aria-hidden="true"
            >
              ⌕
            </span>
            <input
              className="min-w-0 flex-1 border-0 px-3 py-2 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-brand-500"
              placeholder="Search item, SKU or warehouse..."
              aria-label="Search inventory"
              value={q}
              onChange={(event) => setQ(event.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <select
              className="input sm:w-44"
              value={warehouseId}
              onChange={(event) => setWarehouseId(event.target.value)}
              aria-label="Filter inventory by warehouse"
            >
              <option value="">All warehouses</option>
              {(warehouses?.data || []).map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </select>
            <select
              className="input sm:w-40"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filter inventory by category"
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <label className="inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 shadow-sm">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(event) => setLowStockOnly(event.target.checked)}
                className="mr-2"
              />
              Low stock
            </label>
            <PermissionGate permission="STOCK_ADJUST">
              <button
                type="button"
                className="rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
                onClick={() => navigate("/stock-adjustments")}
              >
                Adjust Stock
              </button>
            </PermissionGate>
            <PermissionGate permission="STOCK_TRANSFER">
              <button
                type="button"
                className="rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
                onClick={() => navigate("/stock-transfers")}
              >
                Transfer
              </button>
            </PermissionGate>
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-md bg-lime-300 px-3 py-2 text-xs font-semibold text-gray-950 shadow-sm hover:bg-lime-400 disabled:opacity-50"
              onClick={exportLedger}
              disabled={!filteredRows.length}
            >
              Export
            </button>
          </div>
        </div>

        {error ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">Inventory could not be loaded.</p>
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
            Loading inventory...
          </div>
        ) : (
          <>
            <div className="border-b border-gray-100 px-4 py-2 text-[11px] text-gray-400">
              Showing {filteredRows.length} of {rows.length} inventory records
            </div>
            {filteredRows.length ? (
              <div className="overflow-x-auto">
                <table className="table min-w-[950px]">
                  <thead>
                    <tr>
                      <th>SKU</th>
                      <th>Product</th>
                      <th>Category</th>
                      <th>Warehouse</th>
                      <th>On Hand</th>
                      <th>Reserved</th>
                      <th>Available</th>
                      <th>Reorder</th>
                      <th>Stock Health</th>
                      <th>Unit Cost</th>
                      <th>Total Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map((row) => {
                      const onHand = Number(row.quantityOnHand || 0);
                      const reserved = Number(row.quantityReserved || 0);
                      const available = onHand - reserved;
                      const reorder = Number(row.product?.reorderLevel || 0);
                      const low = reorder > 0 && onHand <= reorder;
                      const cost = Number(row.product?.costPrice || 0);
                      const initials = (row.product?.name || "?")
                        .split(" ")
                        .slice(0, 2)
                        .map((word) => word[0])
                        .join("")
                        .toUpperCase();

                      return (
                        <tr
                          key={row.id}
                          onClick={() => setLedgerProduct(row.product)}
                          className="cursor-pointer"
                        >
                          <td>
                            <span className="rounded-md bg-gray-100 px-2 py-1 font-mono text-xs font-semibold text-gray-700">
                              {row.product?.sku || "-"}
                            </span>
                          </td>
                          <td>
                            <div className="flex items-center gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-xs font-bold text-lime-300">
                                {initials}
                              </span>
                              <div className="min-w-0">
                                <p className="max-w-44 truncate font-semibold text-gray-900">
                                  {row.product?.name || "-"}
                                </p>
                                <p className="mt-0.5 text-[11px] text-gray-400">
                                  Product inventory
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="text-xs text-gray-600">
                            {row.product?.category?.name || "Uncategorized"}
                          </td>
                          <td className="text-xs text-gray-600">
                            {row.warehouse?.name || "-"}
                          </td>
                          <td className="font-semibold text-gray-900">
                            {number(onHand)}
                          </td>
                          <td className="text-gray-600">
                            {number(reserved)}
                          </td>
                          <td className="font-semibold text-gray-900">
                            {number(available)}
                          </td>
                          <td className="text-gray-600">
                            {number(reorder)}
                          </td>
                          <td>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                low
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-lime-100 text-lime-800"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  low ? "bg-amber-500" : "bg-lime-600"
                                }`}
                              />
                              {low ? "Low stock" : "Healthy"}
                            </span>
                          </td>
                          <td className="text-xs text-gray-600">
                            {money(cost)}
                          </td>
                          <td className="font-semibold text-gray-900">
                            {money(onHand * cost)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-10 text-center text-sm text-gray-400">
                No inventory records match the current search or filters.
              </div>
            )}
          </>
        )}
      </div>

      <Modal
        open={!!ledgerProduct}
        onClose={() => setLedgerProduct(null)}
        title={`Movement Ledger — ${ledgerProduct?.name || ""}`}
        wide
      >
        {movementsLoading ? (
          <div className="p-8 text-center text-sm text-gray-400">
            Loading movement ledger...
          </div>
        ) : (
          <DataTable
            rows={movements?.data || []}
            columns={[
              {
                key: "createdAt",
                header: "Date",
                render: (row) => new Date(row.createdAt).toLocaleString(),
              },
              { key: "txnType", header: "Type" },
              {
                key: "warehouse",
                header: "Warehouse",
                render: (row) => row.warehouse?.name,
              },
              { key: "quantityIn", header: "In" },
              { key: "quantityOut", header: "Out" },
              { key: "balanceAfter", header: "Balance" },
              { key: "reference", header: "Reference" },
              {
                key: "user",
                header: "By",
                render: (row) => row.user?.fullName,
              },
            ]}
          />
        )}
      </Modal>
    </div>
  );
}
