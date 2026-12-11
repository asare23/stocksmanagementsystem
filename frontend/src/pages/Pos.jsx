import { useMemo, useState } from "react";
import api from "../api/client";
import { useApi } from "../api/useApi";
import { useAuth } from "../context/AuthContext";
import ErrorMessage from "../components/ErrorMessage";

const PAYMENT_METHODS = [
  { value: "CASH", label: "Cash", icon: "▣" },
  { value: "CARD", label: "Card", icon: "▤" },
  { value: "MOBILE_MONEY", label: "Mobile Money", icon: "▯" },
  { value: "CREDIT", label: "Credit", icon: "◷" },
  { value: "BANK_TRANSFER", label: "Bank Transfer", icon: "⇄" },
];

const money = (value) =>
  `GHS ${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const initials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase() || "POS";

export default function Pos() {
  const { user } = useAuth();
  const {
    data: products,
    loading: productsLoading,
    error: productsError,
  } = useApi("/products", { params: { pageSize: 200, status: "ACTIVE" } });
  const { data: customers } = useApi("/customers", {
    params: { pageSize: 200 },
  });
  const { data: warehouses } = useApi("/warehouses");
  const { data: branches } = useApi("/branches");

  const [cart, setCart] = useState([]);
  const [customerId, setCustomerId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [lastSale, setLastSale] = useState(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const productRows = products?.data || [];
  const categoryRows = useMemo(
    () =>
      Array.from(
        new Set(
          productRows
            .map((product) => product.category?.name)
            .filter(Boolean),
        ),
      ).sort((first, second) => first.localeCompare(second)),
    [productRows],
  );
  const filteredProducts = productRows.filter((product) => {
    const term = search.trim().toLowerCase();
    const matchesSearch =
      !term ||
      [
        product.name,
        product.sku,
        product.partNumber,
        product.category?.name,
        product.brand?.name,
        ...(product.barcodes || []).map((barcode) => barcode.barcode),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    const matchesCategory =
      !categoryFilter || product.category?.name === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const subtotal = cart.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0,
  );
  const discountTotal = cart.reduce(
    (sum, item) => sum + Number(item.discount || 0),
    0,
  );
  const taxTotal = cart.reduce(
    (sum, item) => sum + Number(item.tax || 0),
    0,
  );
  const total = subtotal - discountTotal + taxTotal;
  const totalUnits = cart.reduce((sum, item) => sum + item.quantity, 0);

  const addToCart = (product) => {
    setCart((currentCart) => {
      const existing = currentCart.find(
        (item) => item.productId === product.id,
      );
      if (existing) {
        return currentCart.map((item) =>
          item.productId === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [
        ...currentCart,
        {
          productId: product.id,
          name: product.name,
          sku: product.sku,
          quantity: 1,
          unitPrice: Number(product.sellingPrice),
          discount: 0,
          tax: 0,
        },
      ];
    });
  };

  const updateLine = (productId, patch) => {
    setCart((currentCart) =>
      currentCart.map((item) =>
        item.productId === productId ? { ...item, ...patch } : item,
      ),
    );
  };

  const removeLine = (productId) =>
    setCart((currentCart) =>
      currentCart.filter((item) => item.productId !== productId),
    );

  const checkout = async () => {
    if (!warehouseId || !branchId || !cart.length || saving) return;
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.post("/sales", {
        customerId: customerId || undefined,
        branchId,
        warehouseId,
        items: cart.map(({ name, sku, ...item }) => item),
        payments: [{ method: paymentMethod, amount: total }],
      });
      setLastSale(data);
      setCart([]);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setSaving(false);
    }
  };

  const selectedBranch = (branches?.data || []).find(
    (branch) => branch.id === branchId,
  );
  const selectedWarehouse = (warehouses?.data || []).find(
    (warehouse) => warehouse.id === warehouseId,
  );

  return (
    <div className="flex h-[calc(100dvh-5rem)] min-h-0 flex-col gap-3 overflow-hidden md:h-[calc(100dvh-3rem)]">
      <header className="flex shrink-0 flex-col gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between md:p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-lg text-lime-300">
            ▰
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-gray-950">
                POS / New Sale
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-lime-200 bg-lime-50 px-2.5 py-1 text-[10px] font-semibold text-lime-800">
                <span className="h-1.5 w-1.5 rounded-full bg-lime-500" />
                Sales terminal
              </span>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              {new Date().toLocaleDateString()}{" "}
              <span className="mx-1 text-gray-300">·</span>
              {selectedBranch?.name || "Select branch"}{" "}
              <span className="mx-1 text-gray-300">·</span>
              {selectedWarehouse?.name || "Select warehouse"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 self-end sm:self-auto">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-lime-100 text-[10px] font-bold text-lime-800">
            {initials(user?.fullName || user?.name || "POS")}
          </span>
          <span className="text-right">
            <span className="block text-xs font-semibold text-gray-800">
              {user?.fullName || user?.name || "Sales user"}
            </span>
            <span className="block text-[10px] text-gray-400">
              {user?.role?.replace(/_/g, " ") || "Cashier"}
            </span>
          </span>
        </div>
      </header>

      {lastSale && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-lime-200 bg-lime-50 p-3">
          <div>
            <p className="text-sm font-semibold text-lime-900">
              Sale completed: {lastSale.invoiceNumber}
            </p>
            <p className="mt-0.5 text-xs text-lime-800">
              {money(lastSale.total)} · Payment status{" "}
              {lastSale.paymentStatus?.replace(/_/g, " ")}
            </p>
          </div>
          <button
            type="button"
            className="rounded-full border border-lime-300 px-3 py-1.5 text-xs font-semibold text-lime-900 hover:bg-lime-100"
            onClick={() => setLastSale(null)}
          >
            Dismiss
          </button>
        </div>
      )}
      <ErrorMessage error={error} />

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto md:grid-cols-[minmax(0,1.55fr)_minmax(260px,0.95fr)] md:overflow-hidden">
        <div className="space-y-3 md:flex md:min-h-0 md:flex-col">
          <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-100 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">
                    Find Products
                  </h2>
                  <p className="mt-0.5 text-[11px] text-gray-500">
                    Search by product name, SKU, barcode or category.
                  </p>
                </div>
                <span className="text-[11px] text-gray-400">
                  {filteredProducts.length} of {productRows.length} products
                </span>
              </div>
              <div className="mt-3 flex overflow-hidden rounded-full border border-gray-200 bg-gray-50 shadow-sm">
                <span
                  className="flex w-10 shrink-0 items-center justify-center border-r border-gray-200 text-sm text-gray-500"
                  aria-hidden="true"
                >
                  ⌕
                </span>
                <input
                  className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2.5 text-xs text-gray-900 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-brand-500"
                  placeholder="Search products by name, SKU or barcode..."
                  aria-label="Search POS products"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                {search && (
                  <button
                    type="button"
                    className="px-3 text-xs font-medium text-gray-500 hover:text-gray-900"
                    onClick={() => setSearch("")}
                  >
                    Clear
                  </button>
                )}
              </div>
              {categoryRows.length > 0 && (
                <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                  <button
                    type="button"
                    className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold ${
                      !categoryFilter
                        ? "bg-gray-950 text-white"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                    onClick={() => setCategoryFilter("")}
                  >
                    All Categories
                  </button>
                  {categoryRows.map((category) => (
                    <button
                      type="button"
                      key={category}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold ${
                        categoryFilter === category
                          ? "bg-gray-950 text-white"
                          : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}
                      onClick={() => setCategoryFilter(category)}
                    >
                      {category}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {productsError ? (
              <div className="p-6 text-center text-sm text-red-600">
                Products could not be loaded. Refresh the page and try again.
              </div>
            ) : productsLoading ? (
              <div className="p-6 text-center text-sm text-gray-400">
                Loading products...
              </div>
            ) : filteredProducts.length ? (
              <div className="max-h-48 overflow-auto md:max-h-56">
                <table className="table min-w-[560px]">
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <th>Product</th>
                      <th>SKU</th>
                      <th>Category</th>
                      <th>Price</th>
                      <th className="text-right">Add</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProducts.slice(0, 40).map((product) => (
                      <tr key={product.id}>
                        <td>
                          <span className="block max-w-56 truncate text-xs font-semibold text-gray-900">
                            {product.name}
                          </span>
                          {product.brand?.name && (
                            <span className="mt-0.5 block text-[10px] text-gray-400">
                              {product.brand.name}
                            </span>
                          )}
                        </td>
                        <td>
                          <span className="rounded-md bg-gray-100 px-2 py-1 font-mono text-[10px] font-semibold text-gray-700">
                            {product.sku}
                          </span>
                        </td>
                        <td className="text-xs text-gray-500">
                          {product.category?.name || "—"}
                        </td>
                        <td className="whitespace-nowrap text-xs font-semibold text-gray-900">
                          {money(product.sellingPrice)}
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            className="rounded-full bg-lime-300 px-3 py-1.5 text-[11px] font-semibold text-gray-950 hover:bg-lime-400"
                            onClick={() => addToCart(product)}
                          >
                            + Add
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredProducts.length > 40 && (
                  <p className="border-t border-gray-100 px-4 py-2 text-center text-[10px] text-gray-400">
                    Showing the first 40 matches. Refine your search to narrow
                    the results.
                  </p>
                )}
              </div>
            ) : (
              <div className="p-8 text-center">
                <p className="text-sm font-semibold text-gray-800">
                  No matching products
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Try a different name, SKU, barcode or category.
                </p>
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:flex md:min-h-0 md:flex-1 md:flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-gray-900">
                  Current Cart
                </h2>
                <span className="rounded-full bg-lime-100 px-2 py-0.5 text-[10px] font-semibold text-lime-800">
                  {cart.length} {cart.length === 1 ? "line" : "lines"}
                </span>
                <span className="text-[11px] text-gray-400">
                  · Total units: {totalUnits}
                </span>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  className="text-[11px] font-medium text-gray-500 hover:text-red-600"
                  onClick={() => setCart([])}
                >
                  Clear cart
                </button>
              )}
            </div>

            {cart.length ? (
              <div className="overflow-x-auto md:min-h-0 md:flex-1 md:overflow-auto">
                <table className="table min-w-[680px]">
                  <thead>
                    <tr>
                      <th>Item Description</th>
                      <th>Quantity</th>
                      <th>Price</th>
                      <th>Discount</th>
                      <th className="text-right">Subtotal</th>
                      <th aria-label="Remove item" />
                    </tr>
                  </thead>
                  <tbody>
                    {cart.map((item) => {
                      const lineSubtotal =
                        item.quantity * item.unitPrice -
                        Number(item.discount || 0) +
                        Number(item.tax || 0);
                      return (
                        <tr key={item.productId}>
                          <td>
                            <span className="block max-w-52 truncate text-xs font-semibold text-gray-900">
                              {item.name}
                            </span>
                            <span className="mt-0.5 block font-mono text-[10px] text-gray-400">
                              SKU: {item.sku}
                            </span>
                          </td>
                          <td>
                            <input
                              className="input !w-20 px-2 py-1.5 text-center text-xs"
                              type="number"
                              min="1"
                              step="1"
                              aria-label={`Quantity for ${item.name}`}
                              value={item.quantity}
                              onChange={(event) =>
                                updateLine(item.productId, {
                                  quantity: Math.max(
                                    1,
                                    Math.floor(
                                      Number(event.target.value) || 1,
                                    ),
                                  ),
                                })
                              }
                            />
                          </td>
                          <td>
                            <input
                              className="input !w-24 px-2 py-1.5 text-right text-xs"
                              type="number"
                              min="0"
                              step="any"
                              aria-label={`Unit price for ${item.name}`}
                              value={item.unitPrice}
                              onChange={(event) =>
                                updateLine(item.productId, {
                                  unitPrice: Math.max(
                                    0,
                                    Number(event.target.value) || 0,
                                  ),
                                })
                              }
                            />
                          </td>
                          <td>
                            <input
                              className="input !w-20 px-2 py-1.5 text-right text-xs"
                              type="number"
                              min="0"
                              step="any"
                              aria-label={`Discount for ${item.name}`}
                              value={item.discount}
                              onChange={(event) =>
                                updateLine(item.productId, {
                                  discount: Math.max(
                                    0,
                                    Number(event.target.value) || 0,
                                  ),
                                })
                              }
                            />
                          </td>
                          <td className="text-right text-xs font-semibold text-gray-900">
                            {money(lineSubtotal)}
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              className="rounded-md px-2 py-1 text-lg leading-none text-gray-400 hover:bg-red-50 hover:text-red-600"
                              aria-label={`Remove ${item.name}`}
                              onClick={() => removeLine(item.productId)}
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex min-h-40 flex-col items-center justify-center px-6 py-8 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-lg text-gray-500">
                  ▤
                </span>
                <p className="mt-3 text-sm font-semibold text-gray-800">
                  Your cart is empty
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Search the product list above and add items to this sale.
                </p>
              </div>
            )}
          </section>
        </div>

        <aside className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:min-h-0">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">
                Sales Checkout
              </h2>
              <p className="mt-0.5 text-[10px] text-gray-400">
                Review details before completing the sale
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-lime-700">
              <span className="h-2 w-2 rounded-full bg-lime-500" />
              Ready
            </span>
          </div>

          <div className="space-y-3 p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label className="label">Branch *</label>
                <select
                  className="input"
                  required
                  value={branchId}
                  onChange={(event) => setBranchId(event.target.value)}
                >
                  <option value="">-- select branch --</option>
                  {(branches?.data || []).map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Warehouse *</label>
                <select
                  className="input"
                  required
                  value={warehouseId}
                  onChange={(event) => setWarehouseId(event.target.value)}
                >
                  <option value="">-- select warehouse --</option>
                  {(warehouses?.data || []).map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="label">Customer</label>
              <select
                className="input"
                value={customerId}
                onChange={(event) => setCustomerId(event.target.value)}
              >
                <option value="">Walk-in Customer</option>
                {(customers?.data || []).map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                    {customer.phone ? ` · ${customer.phone}` : ""}
                  </option>
                ))}
              </select>
            </div>

            <fieldset>
              <legend className="label">Payment Method *</legend>
              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_METHODS.map((method) => (
                  <button
                    type="button"
                    key={method.value}
                    aria-pressed={paymentMethod === method.value}
                    className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-center transition ${
                      paymentMethod === method.value
                        ? "border-lime-300 bg-lime-50 text-gray-950 ring-1 ring-lime-200"
                        : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                    }`}
                    onClick={() => setPaymentMethod(method.value)}
                  >
                    <span
                      className={`text-sm ${
                        paymentMethod === method.value
                          ? "text-lime-700"
                          : "text-gray-500"
                      }`}
                    >
                      {method.icon}
                    </span>
                    <span className="text-[10px] font-semibold">
                      {method.label}
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50/70 p-3">
              <div className="flex items-center justify-between text-xs text-gray-600">
                <span>Subtotal ({totalUnits} units)</span>
                <span className="font-mono">{money(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-lime-700">
                <span>Discount</span>
                <span className="font-mono">− {money(discountTotal)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-gray-600">
                <span>Tax</span>
                <span className="font-mono">{money(taxTotal)}</span>
              </div>
              <div className="my-2 border-t border-dashed border-gray-300" />
              <div className="flex items-end justify-between gap-2">
                <span className="text-xs font-semibold text-gray-800">
                  Total Payable
                </span>
                <span className="text-xl font-bold tracking-tight text-gray-950">
                  {money(total)}
                </span>
              </div>
            </div>

            <button
              type="button"
              className="w-full rounded-xl bg-lime-300 px-4 py-3 text-sm font-bold text-gray-950 shadow-sm transition hover:bg-lime-400 focus:outline-none focus:ring-2 focus:ring-lime-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={
                saving || !cart.length || !warehouseId || !branchId
              }
              onClick={checkout}
            >
              {saving
                ? "Processing sale..."
                : `Complete Sale (${money(total)})`}
            </button>
            {(!branchId || !warehouseId) && (
              <p className="text-center text-[10px] text-gray-400">
                Select a branch and warehouse to complete this sale.
              </p>
            )}
          </div>
        </aside>
      </div>

      <footer className="flex shrink-0 flex-col gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-[10px] text-gray-500 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-lime-400 align-middle" />
          POS sale records and stock updates are processed together
        </span>
        <span>
          {selectedWarehouse?.name || "Warehouse not selected"}
          <span className="mx-2 text-gray-300">·</span>
          {selectedBranch?.name || "Branch not selected"}
        </span>
      </footer>
    </div>
  );
}
