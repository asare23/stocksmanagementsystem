import { useState } from "react";
import { useApi } from "../api/useApi";
import DataTable from "../components/DataTable";
import ErrorMessage from "../components/ErrorMessage";

const TABS = [
  {
    key: "current-stock",
    label: "Current Stock",
    url: "/reports/inventory/current-stock",
  },
  { key: "valuation", label: "Stock Valuation", url: "/reports/inventory/valuation" },
  { key: "dead-stock", label: "Dead Stock", url: "/reports/inventory/dead-stock" },
  { key: "fast-moving", label: "Fast Moving", url: "/reports/inventory/fast-moving" },
  { key: "slow-moving", label: "Slow Moving", url: "/reports/inventory/slow-moving" },
  { key: "sales-period", label: "Sales by Period", url: "/reports/sales/by-period" },
  {
    key: "sales-dimension",
    label: "Sales by Product",
    url: "/reports/sales/by-dimension",
    params: { by: "product" },
  },
  { key: "profit", label: "Profit by Product", url: "/reports/sales/profit-by-product" },
  { key: "purchase-history", label: "Purchase History", url: "/reports/purchases/history" },
  { key: "outstanding-po", label: "Outstanding POs", url: "/reports/purchases/outstanding" },
  {
    key: "supplier-perf",
    label: "Supplier Performance",
    url: "/reports/purchases/supplier-performance",
  },
  { key: "financial", label: "Financial Summary", url: "/reports/financial/summary" },
];

const COLUMN_SETS = {
  "current-stock": [
    { key: "product", header: "Product", render: (row) => row.product?.name },
    { key: "warehouse", header: "Warehouse", render: (row) => row.warehouse?.name },
    { key: "quantityOnHand", header: "On Hand" },
    { key: "availableStock", header: "Available" },
  ],
  valuation: [
    { key: "product", header: "Product" },
    { key: "sku", header: "SKU" },
    { key: "warehouse", header: "Warehouse" },
    { key: "quantityOnHand", header: "Qty" },
    { key: "costPrice", header: "Cost", render: (row) => Number(row.costPrice).toFixed(2) },
    { key: "value", header: "Value", render: (row) => Number(row.value).toFixed(2) },
  ],
  "dead-stock": [
    { key: "product", header: "Product", render: (row) => row.product?.name },
    { key: "quantityOnHand", header: "Qty on Hand" },
  ],
  "fast-moving": [
    { key: "product", header: "Product", render: (row) => row.product?.name },
    { key: "quantitySold", header: "Qty Sold (30d)" },
  ],
  "slow-moving": [
    { key: "product", header: "Product", render: (row) => row.product?.name },
    { key: "quantitySold", header: "Qty Sold (30d)" },
  ],
  "sales-period": [
    { key: "period", header: "Period" },
    { key: "total", header: "Total Sales", render: (row) => Number(row.total).toFixed(2) },
  ],
  "sales-dimension": [
    { key: "label", header: "Product" },
    { key: "total", header: "Revenue", render: (row) => Number(row.total).toFixed(2) },
  ],
  profit: [
    { key: "product", header: "Product" },
    { key: "sku", header: "SKU" },
    { key: "quantitySold", header: "Qty Sold" },
    { key: "revenue", header: "Revenue", render: (row) => Number(row.revenue).toFixed(2) },
    { key: "cost", header: "COGS", render: (row) => Number(row.cost).toFixed(2) },
    { key: "grossProfit", header: "Gross Profit", render: (row) => Number(row.grossProfit).toFixed(2) },
  ],
  "purchase-history": [
    { key: "poNumber", header: "PO #" },
    { key: "supplier", header: "Supplier", render: (row) => row.supplier?.name },
    { key: "status", header: "Status" },
    { key: "totalAmount", header: "Total", render: (row) => Number(row.totalAmount).toFixed(2) },
  ],
  "outstanding-po": [
    { key: "poNumber", header: "PO #" },
    { key: "supplier", header: "Supplier", render: (row) => row.supplier?.name },
    { key: "status", header: "Status" },
    { key: "totalAmount", header: "Total", render: (row) => Number(row.totalAmount).toFixed(2) },
  ],
  "supplier-perf": [
    { key: "supplier", header: "Supplier" },
    { key: "totalOrders", header: "Total Orders" },
    { key: "totalValue", header: "Total Value", render: (row) => Number(row.totalValue).toFixed(2) },
    { key: "cancelledOrders", header: "Cancelled" },
  ],
  financial: [
    { key: "label", header: "Financial Metric" },
    {
      key: "value",
      header: "Value",
      render: (row) =>
        typeof row.value === "number" ? row.value.toFixed(2) : row.value,
    },
  ],
};

const formatLabel = (key) =>
  key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (letter) => letter.toUpperCase());

const csvEscape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;

function ReportContent({
  tab,
  warehouseId,
  setWarehouseId,
  warehouses,
  query,
  setQuery,
}) {
  const params = {
    ...tab.params,
    ...(tab.key === "current-stock" && warehouseId ? { warehouseId } : {}),
  };
  const { data, loading, error, refetch } = useApi(tab.url, { params });
  const columns = COLUMN_SETS[tab.key] || [];
  const rows =
    tab.key === "financial"
      ? Object.entries(
          data && typeof data === "object" && !Array.isArray(data) ? data : {},
        )
          .filter(([, value]) =>
            ["number", "string", "boolean"].includes(typeof value),
          )
          .map(([key, value]) => ({ label: formatLabel(key), value }))
      : Array.isArray(data?.data)
        ? data.data.filter((row) => row && typeof row === "object")
        : [];
  const selectedWarehouse = warehouses.find(
    (warehouse) => warehouse.id === warehouseId,
  );
  const searchableRows = rows.filter((row) => {
    const term = query.trim().toLowerCase();
    const matchesSearch =
      !term || JSON.stringify(row).toLowerCase().includes(term);
    const matchesWarehouse =
      !warehouseId ||
      (tab.key === "current-stock" && row.warehouseId === warehouseId) ||
      (tab.key === "valuation" &&
        row.warehouse === selectedWarehouse?.name);
    return matchesSearch && matchesWarehouse;
  });
  const supportsWarehouseFilter = ["current-stock", "valuation"].includes(
    tab.key,
  );

  const exportCsv = () => {
    const csvRows = [
      columns.map((column) => column.header),
      ...searchableRows.map((row) =>
        columns.map((column) =>
          column.render ? column.render(row) : row[column.key],
        ),
      ),
    ];
    const csv = csvRows
      .map((row) => row.map(csvEscape).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `${tab.key}-report.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="grid gap-2 border-b border-gray-100 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-[minmax(190px,1fr)_minmax(230px,1.3fr)_auto]">
        {supportsWarehouseFilter ? (
          <select
            className="input rounded-full"
            value={warehouseId}
            onChange={(event) => setWarehouseId(event.target.value)}
            aria-label="Filter report by warehouse"
          >
            <option value="">All Warehouses</option>
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.name}
              </option>
            ))}
          </select>
        ) : (
          <div className="hidden xl:block" />
        )}
        <div className="flex min-w-0 overflow-hidden rounded-full border border-gray-200 bg-gray-50 shadow-sm">
          <span
            className="flex w-10 shrink-0 items-center justify-center border-r border-gray-200 text-sm text-gray-500"
            aria-hidden="true"
          >
            ⌕
          </span>
          <input
            className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-xs text-gray-900 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-brand-500"
            placeholder="Filter report rows..."
            aria-label="Search report rows"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              className="px-3 text-xs font-medium text-gray-500 hover:text-gray-900"
              onClick={() => setQuery("")}
            >
              Clear
            </button>
          )}
        </div>
        <button
          type="button"
          className="inline-flex items-center justify-center rounded-full bg-lime-300 px-4 py-2 text-xs font-semibold text-gray-950 transition hover:bg-lime-400 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!searchableRows.length || loading}
          onClick={exportCsv}
        >
          ↓ Export CSV
        </button>
      </div>

      {error ? (
        <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <ErrorMessage error={error} />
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
          Loading {tab.label.toLowerCase()} report...
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-2 text-[11px] text-gray-500">
            <span>
              {tab.label}
              {tab.key === "valuation" && data?.totalValue !== undefined
                ? ` · Total stock value ${Number(data.totalValue).toFixed(2)}`
                : ""}
            </span>
            <span>
              Showing {searchableRows.length} of {rows.length} rows
            </span>
          </div>
          {searchableRows.length ? (
            <DataTable rows={searchableRows} columns={columns} />
          ) : (
            <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-gray-50 text-lg text-gray-600">
                ▤
              </span>
              <h2 className="mt-3 text-sm font-semibold text-gray-900">
                No report rows found
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                {query || warehouseId
                  ? "Try changing the search or warehouse filter."
                  : "There is no data available for this report yet."}
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default function Reports() {
  const [tab, setTab] = useState(TABS[0]);
  const [query, setQuery] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const { data: warehouses } = useApi("/warehouses");
  const warehouseRows = warehouses?.data || [];

  const changeTab = (nextTab) => {
    setTab(nextTab);
    setQuery("");
    setWarehouseId("");
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-lg text-lime-300 shadow-sm">
            ▥
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
                Reports
              </h1>
              <span className="rounded-full bg-lime-100 px-2.5 py-1 text-[10px] font-semibold text-lime-800">
                Analytics &amp; Exports
              </span>
            </div>
            <p className="mt-1 text-xs text-gray-500 sm:text-sm">
              Explore live inventory, sales, purchasing and financial data.
            </p>
          </div>
        </div>
      </header>

      <nav
        className="flex gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-2 shadow-sm"
        aria-label="Report types"
      >
        {TABS.map((report) => (
          <button
            type="button"
            key={report.key}
            className={`shrink-0 rounded-full px-3 py-2 text-[11px] font-semibold transition ${
              tab.key === report.key
                ? "bg-gray-950 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            }`}
            aria-pressed={tab.key === report.key}
            onClick={() => changeTab(report)}
          >
            {report.label}
          </button>
        ))}
      </nav>

      <ReportContent
        key={`${tab.key}:${warehouseId}`}
        tab={tab}
        warehouseId={warehouseId}
        setWarehouseId={setWarehouseId}
        warehouses={warehouseRows}
        query={query}
        setQuery={setQuery}
      />

      <footer className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-[11px] text-gray-500 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-lime-400 align-middle" />
          Reports are generated from live inventory and transaction data
        </span>
        <span>Current report: {tab.label}</span>
      </footer>
    </div>
  );
}
