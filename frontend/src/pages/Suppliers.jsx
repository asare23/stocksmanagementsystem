import { useMemo, useState } from "react";
import api from "../api/client";
import { useApi } from "../api/useApi";
import Modal from "../components/Modal";
import ErrorMessage from "../components/ErrorMessage";
import PermissionGate from "../components/PermissionGate";

const emptyForm = {
  code: "",
  name: "",
  contactPerson: "",
  phone: "",
  email: "",
  address: "",
  country: "",
  taxId: "",
  paymentTerms: "",
  creditLimit: "",
  status: "ACTIVE",
};

const openPoStatuses = [
  "PENDING_APPROVAL",
  "SUBMITTED",
  "APPROVED",
  "PARTIALLY_RECEIVED",
];

function SupplierMetric({ label, value, note, icon, accent = false }) {
  return (
    <div className="card flex min-h-[108px] items-start justify-between p-4">
      <div className="min-w-0">
        <p className="text-xs font-medium text-gray-500">{label}</p>
        <p
          className={`mt-2 truncate text-xl font-bold ${
            accent ? "text-lime-700" : "text-gray-950"
          }`}
        >
          {value}
        </p>
        <p className="mt-1 truncate text-[11px] text-gray-400">{note}</p>
      </div>
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm ${
          accent
            ? "bg-lime-100 text-lime-700"
            : "bg-gray-100 text-gray-500"
        }`}
      >
        {icon}
      </span>
    </div>
  );
}

function initials(name) {
  return (name || "?")
    .split(" ")
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

export default function Suppliers() {
  const { data, loading, error: loadError, refetch } = useApi("/suppliers");
  const { data: purchaseOrders } = useApi("/purchase-orders");
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [termsFilter, setTermsFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const suppliers = data?.data || [];
  const orders = purchaseOrders?.data || [];

  const openOrders = useMemo(
    () => orders.filter((order) => openPoStatuses.includes(order.status)),
    [orders],
  );
  const openPayables = openOrders.reduce(
    (sum, order) => sum + Number(order.totalAmount || 0),
    0,
  );
  const activeSupplierCount = suppliers.filter(
    (supplier) => supplier.status === "ACTIVE",
  ).length;
  const activeOrderSupplierCount = new Set(
    openOrders.map((order) => order.supplierId),
  ).size;

  const terms = useMemo(
    () =>
      [...new Set(suppliers.map((supplier) => supplier.paymentTerms).filter(Boolean))]
        .sort(),
    [suppliers],
  );

  const rows = suppliers.filter((supplier) => {
    const normalizedQuery = q.trim().toLowerCase();
    const matchesSearch =
      !normalizedQuery ||
      [
        supplier.code,
        supplier.name,
        supplier.contactPerson,
        supplier.phone,
        supplier.email,
        supplier.address,
        supplier.country,
        supplier.paymentTerms,
      ]
        .filter(Boolean)
        .some((value) =>
          String(value).toLowerCase().includes(normalizedQuery),
        );
    const matchesStatus =
      !statusFilter || supplier.status === statusFilter;
    const matchesTerms =
      !termsFilter || supplier.paymentTerms === termsFilter;
    return matchesSearch && matchesStatus && matchesTerms;
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setError(null);
    setOpen(true);
  };

  const openEdit = (supplier) => {
    setEditing(supplier);
    setForm({
      ...emptyForm,
      ...supplier,
      creditLimit: supplier.creditLimit ?? "",
    });
    setError(null);
    setOpen(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        creditLimit:
          form.creditLimit === "" ? null : Number(form.creditLimit),
      };
      if (editing) {
        await api.put(`/suppliers/${editing.id}`, payload);
      } else {
        await api.post("/suppliers", payload);
      }
      setOpen(false);
      refetch();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const exportDirectory = () => {
    const escape = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
      ["Code", "Supplier Name", "Contact", "Phone", "Email", "Terms", "Status"],
      ...rows.map((supplier) => [
        supplier.code,
        supplier.name,
        supplier.contactPerson,
        supplier.phone,
        supplier.email,
        supplier.paymentTerms,
        supplier.status,
      ]),
    ]
      .map((row) => row.map(escape).join(","))
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "suppliers.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-950 text-lg text-lime-300 shadow-sm">
            ◫
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime-700">
              Purchasing
            </p>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
              Suppliers Directory
            </h1>
            <p className="mt-1 text-xs text-gray-500 sm:text-sm">
              Manage vendor details, procurement contacts and payment terms.
            </p>
          </div>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button
            type="button"
            className="inline-flex flex-1 items-center justify-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm transition-colors hover:bg-gray-50 sm:flex-none"
            onClick={exportDirectory}
            disabled={!rows.length}
          >
            Export Directory
          </button>
          <PermissionGate permission="PURCHASE_CREATE">
            <button
              type="button"
              className="inline-flex flex-1 items-center justify-center rounded-lg bg-lime-300 px-4 py-2 text-sm font-semibold text-gray-950 shadow-sm transition-colors hover:bg-lime-400 focus:outline-none focus:ring-2 focus:ring-lime-300 focus:ring-offset-2 sm:flex-none"
              onClick={openCreate}
            >
              <span className="mr-1.5 text-base leading-none">+</span>
              New Supplier
            </button>
          </PermissionGate>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SupplierMetric
          label="Total Suppliers"
          value={loading ? "—" : suppliers.length}
          note={`${activeSupplierCount} active vendors`}
          icon="▦"
        />
        <SupplierMetric
          label="Open Payables"
          value={`GHS ${openPayables.toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`}
          note={`${openOrders.length} open purchase orders`}
          icon="▤"
        />
        <SupplierMetric
          label="Active Purchase Orders"
          value={openOrders.length}
          note={`${activeOrderSupplierCount} suppliers in flight`}
          icon="⇄"
          accent
        />
        <SupplierMetric
          label="Payment Terms"
          value={terms.length}
          note="Configured term groups"
          icon="◷"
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
              placeholder="Search supplier name, code, phone..."
              value={q}
              onChange={(event) => setQ(event.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <select
              className="input sm:w-40"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="Filter suppliers by status"
            >
              <option value="">All status</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
            <select
              className="input sm:w-44"
              value={termsFilter}
              onChange={(event) => setTermsFilter(event.target.value)}
              aria-label="Filter suppliers by payment terms"
            >
              <option value="">All terms</option>
              {terms.map((term) => (
                <option key={term} value={term}>
                  {term}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">
              Suppliers could not be loaded.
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
            Loading suppliers...
          </div>
        ) : (
          <>
            <div className="border-b border-gray-100 px-4 py-2 text-[11px] text-gray-400">
              Showing {rows.length} of {suppliers.length} registered suppliers
            </div>
            {rows.length ? (
              <div className="overflow-x-auto">
                <table className="table min-w-[900px]">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Supplier Name</th>
                      <th>Contact</th>
                      <th>Location</th>
                      <th>Terms</th>
                      <th>Credit Limit</th>
                      <th>Status</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((supplier) => {
                      const active = supplier.status === "ACTIVE";
                      return (
                        <tr key={supplier.id}>
                          <td>
                            <span className="rounded-md bg-gray-100 px-2 py-1 font-mono text-xs font-semibold text-gray-700">
                              {supplier.code}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="flex items-center gap-3 text-left"
                              onClick={() => openEdit(supplier)}
                            >
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-xs font-bold text-lime-300">
                                {initials(supplier.name)}
                              </span>
                              <span className="min-w-0">
                                <span className="block font-semibold text-gray-900">
                                  {supplier.name}
                                </span>
                                <span className="mt-0.5 block text-[11px] text-gray-400">
                                  {supplier.email || "No email"}
                                </span>
                              </span>
                            </button>
                          </td>
                          <td>
                            <div className="text-xs">
                              <p className="font-medium text-gray-800">
                                {supplier.contactPerson || "-"}
                              </p>
                              <p className="mt-0.5 text-gray-400">
                                {supplier.phone || "-"}
                              </p>
                            </div>
                          </td>
                          <td>
                            <span className="block max-w-40 truncate text-xs text-gray-600">
                              {supplier.address || supplier.country || "-"}
                            </span>
                          </td>
                          <td>
                            <span className="rounded-full bg-gray-100 px-2 py-1 text-[11px] font-semibold text-gray-600">
                              {supplier.paymentTerms || "Not set"}
                            </span>
                          </td>
                          <td className="font-medium text-gray-700">
                            {supplier.creditLimit
                              ? `GHS ${Number(supplier.creditLimit).toLocaleString()}`
                              : "-"}
                          </td>
                          <td>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                active
                                  ? "bg-lime-100 text-lime-800"
                                  : "bg-gray-100 text-gray-600"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  active ? "bg-lime-600" : "bg-gray-400"
                                }`}
                              />
                              {supplier.status || "UNKNOWN"}
                            </span>
                          </td>
                          <td className="text-right">
                            <PermissionGate permission="PURCHASE_CREATE">
                              <button
                                type="button"
                                className="rounded-md border border-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-600 hover:border-gray-300 hover:bg-gray-50"
                                onClick={() => openEdit(supplier)}
                              >
                                Edit
                              </button>
                            </PermissionGate>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-10 text-center text-sm text-gray-400">
                No suppliers match the current search or filters.
              </div>
            )}
          </>
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit Supplier" : "New Supplier"}
      >
        <ErrorMessage error={error} />
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          {[
            ["code", "Supplier Code", "text", true],
            ["name", "Supplier Name", "text", true],
            ["contactPerson", "Contact Person", "text", false],
            ["phone", "Phone", "text", false],
            ["email", "Email", "email", false],
            ["country", "Country", "text", false],
            ["taxId", "Tax ID", "text", false],
            ["paymentTerms", "Payment Terms", "text", false],
            ["creditLimit", "Credit Limit", "number", false],
          ].map(([name, label, type, required]) => (
            <div key={name}>
              <label className="label">
                {label}
                {required ? " *" : ""}
              </label>
              <input
                className="input"
                type={type}
                min={type === "number" ? "0" : undefined}
                step={type === "number" ? "any" : undefined}
                value={form[name] ?? ""}
                required={required}
                onChange={(event) =>
                  setForm({ ...form, [name]: event.target.value })
                }
              />
            </div>
          ))}
          <div className="sm:col-span-2">
            <label className="label">Address</label>
            <textarea
              className="input"
              rows={3}
              value={form.address ?? ""}
              onChange={(event) =>
                setForm({ ...form, address: event.target.value })
              }
            />
          </div>
          {editing && (
            <div className="sm:col-span-2">
              <label className="label">Status</label>
              <select
                className="input"
                value={form.status ?? "ACTIVE"}
                onChange={(event) =>
                  setForm({ ...form, status: event.target.value })
                }
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
