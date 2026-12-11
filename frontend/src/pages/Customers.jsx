import { useMemo, useState } from "react";
import api from "../api/client";
import { useApi } from "../api/useApi";
import ErrorMessage from "../components/ErrorMessage";
import Modal from "../components/Modal";
import PermissionGate from "../components/PermissionGate";
import StatusBadge from "../components/StatusBadge";

const PAGE_SIZE = 10;
const CUSTOMER_TYPES = [
  "WALK_IN",
  "INDIVIDUAL",
  "RETAIL",
  "WHOLESALE",
  "CORPORATE",
];
const EMPTY_FORM = {
  code: "",
  name: "",
  phone: "",
  email: "",
  address: "",
  customerType: "WALK_IN",
  creditLimit: "",
  paymentTerms: "",
};

const formatMoney = (value) =>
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
    .toUpperCase() || "?";

const labelForType = (type = "") =>
  type
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

function CustomerMetric({ label, value, note, icon, accent = false }) {
  return (
    <div className="card flex min-h-[112px] items-start justify-between p-4">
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

function accountTypeStyle(type) {
  if (type === "CORPORATE") return "bg-blue-50 text-blue-700";
  if (type === "WHOLESALE") return "bg-purple-50 text-purple-700";
  if (type === "WALK_IN") return "bg-lime-100 text-lime-800";
  return "bg-gray-100 text-gray-700";
}

function escapeCsv(value) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

export default function Customers() {
  const {
    data,
    loading,
    error: loadError,
    refetch,
  } = useApi("/customers", { params: { pageSize: 200 } });
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const customers = data?.data || [];
  const metrics = useMemo(() => {
    const active = customers.filter(
      (customer) => customer.status === "ACTIVE",
    ).length;
    const walkIn = customers.filter((customer) =>
      ["WALK_IN", "RETAIL"].includes(customer.customerType),
    ).length;
    const creditAccounts = customers.filter(
      (customer) => Number(customer.creditLimit || 0) > 0,
    ).length;
    const corporate = customers.filter(
      (customer) => customer.customerType === "CORPORATE",
    ).length;
    const creditLimits = customers.reduce(
      (sum, customer) => sum + Number(customer.creditLimit || 0),
      0,
    );
    return { active, walkIn, creditAccounts, corporate, creditLimits };
  }, [customers]);

  const filteredCustomers = customers.filter((customer) => {
    const term = query.trim().toLowerCase();
    const matchesSearch =
      !term ||
      [
        customer.code,
        customer.name,
        customer.phone,
        customer.email,
        customer.address,
        customer.customerType,
        customer.status,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    const matchesTab =
      activeTab === "ALL" ||
      (activeTab === "WALK_IN" &&
        ["WALK_IN", "RETAIL"].includes(customer.customerType)) ||
      (activeTab === "CORPORATE" &&
        customer.customerType === "CORPORATE") ||
      (activeTab === "CREDIT" && Number(customer.creditLimit || 0) > 0);
    const matchesStatus =
      !statusFilter || customer.status === statusFilter;
    return matchesSearch && matchesTab && matchesStatus;
  });
  const pageCount = Math.max(
    1,
    Math.ceil(filteredCustomers.length / PAGE_SIZE),
  );
  const pageCustomers = filteredCustomers.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  const tabs = [
    { key: "ALL", label: "All Customers", count: customers.length },
    { key: "WALK_IN", label: "Walk-in Retail", count: metrics.walkIn },
    {
      key: "CORPORATE",
      label: "Corporate Accounts",
      count: metrics.corporate,
    },
    {
      key: "CREDIT",
      label: "Credit Accounts",
      count: metrics.creditAccounts,
    },
  ];

  const startCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setError(null);
    setOpen(true);
  };

  const startEdit = (customer) => {
    setEditing(customer);
    setForm({
      ...EMPTY_FORM,
      ...customer,
      creditLimit: customer.creditLimit ?? "",
    });
    setError(null);
    setOpen(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      ...form,
      creditLimit:
        form.creditLimit === "" ? null : Number(form.creditLimit),
    };
    try {
      if (editing) {
        await api.put(`/customers/${editing.id}`, payload);
      } else {
        await api.post("/customers", payload);
      }
      setOpen(false);
      refetch();
    } catch (requestError) {
      setError(requestError);
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = () => {
    const headers = [
      "Customer Code",
      "Name",
      "Phone",
      "Email",
      "Account Type",
      "Credit Limit",
      "Status",
    ];
    const records = filteredCustomers.map((customer) => [
      customer.code,
      customer.name,
      customer.phone,
      customer.email,
      customer.customerType,
      customer.creditLimit,
      customer.status,
    ]);
    const csv = [headers, ...records]
      .map((record) => record.map(escapeCsv).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "customers.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const setFilter = (callback) => {
    callback();
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-lg text-lime-300 shadow-sm">
            ♙
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
                Customers Directory
              </h1>
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
                {loading ? "…" : `${data?.total ?? customers.length} total`}
              </span>
            </div>
            <p className="mt-1 max-w-xl text-xs text-gray-500 sm:text-sm">
              Manage customer profiles, account types and credit limits.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="flex min-w-0 overflow-hidden rounded-full border border-gray-200 bg-white shadow-sm sm:w-72">
            <span
              className="flex w-10 shrink-0 items-center justify-center border-r border-gray-200 bg-gray-50 text-sm text-gray-500"
              aria-hidden="true"
            >
              ⌕
            </span>
            <input
              className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-xs text-gray-900 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-brand-500"
              placeholder="Search name, phone or code..."
              aria-label="Search customers"
              value={query}
              onChange={(event) =>
                setFilter(() => setQuery(event.target.value))
              }
            />
          </div>
          <PermissionGate permission="SALES_CREATE">
            <button
              type="button"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-gray-950 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
              onClick={startCreate}
            >
              <span className="text-lime-300">＋</span> New Customer
            </button>
          </PermissionGate>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <CustomerMetric
          label="Total Active Customers"
          value={loading ? "—" : `${metrics.active} accounts`}
          note={`of ${data?.total ?? customers.length} registered customers`}
          icon="♙"
          accent
        />
        <CustomerMetric
          label="Credit Limits Assigned"
          value={formatMoney(metrics.creditLimits)}
          note={`${metrics.creditAccounts} credit accounts`}
          icon="▣"
        />
        <CustomerMetric
          label="Walk-in & Retail"
          value={`${metrics.walkIn} accounts`}
          note="Customer profiles in this segment"
          icon="▦"
        />
        <CustomerMetric
          label="Corporate & Credit"
          value={`${new Set(
            customers
              .filter(
                (customer) =>
                  customer.customerType === "CORPORATE" ||
                  Number(customer.creditLimit || 0) > 0,
              )
              .map((customer) => customer.id),
          ).size} accounts`}
          note={`${metrics.corporate} corporate · ${metrics.creditAccounts} with credit`}
          icon="✧"
          accent
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-gray-100 p-3 sm:p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-1">
            {tabs.map((tab) => (
              <button
                type="button"
                key={tab.key}
                onClick={() =>
                  setFilter(() => setActiveTab(tab.key))
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[11px] font-semibold transition ${
                  activeTab === tab.key
                    ? "bg-gray-950 text-white"
                    : "text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9px] ${
                    activeTab === tab.key
                      ? "bg-white/15 text-white"
                      : "bg-gray-100 text-gray-500"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="input !w-auto min-w-32 rounded-full"
              value={statusFilter}
              onChange={(event) =>
                setFilter(() => setStatusFilter(event.target.value))
              }
              aria-label="Filter customers by status"
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 transition hover:bg-gray-50"
              onClick={exportCsv}
            >
              ↓ Export CSV
            </button>
          </div>
        </div>

        <ErrorMessage error={error} />

        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">
              Customers could not be loaded.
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
            Loading customers...
          </div>
        ) : (
          <>
            <div className="border-b border-gray-100 px-4 py-2 text-[11px] text-gray-400">
              Showing {filteredCustomers.length ? (page - 1) * PAGE_SIZE + 1 : 0}
              –
              {Math.min(page * PAGE_SIZE, filteredCustomers.length)} of{" "}
              {filteredCustomers.length} customers
            </div>
            {pageCustomers.length ? (
              <div className="overflow-x-auto">
                <table className="table min-w-[850px]">
                  <thead>
                    <tr>
                      <th>Customer Code</th>
                      <th>Name &amp; Contact</th>
                      <th>Account Type</th>
                      <th>Credit Limit</th>
                      <th>Status</th>
                      <th>Added</th>
                      <th className="text-right">Quick Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageCustomers.map((customer) => (
                      <tr key={customer.id}>
                        <td>
                          <span className="rounded-md bg-gray-100 px-2 py-1 font-mono text-[11px] font-semibold text-gray-700">
                            {customer.code}
                          </span>
                        </td>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-lime-100 text-[10px] font-bold text-lime-800">
                              {initials(customer.name)}
                            </span>
                            <span className="min-w-0">
                              <span className="block max-w-48 truncate text-xs font-semibold text-gray-900">
                                {customer.name}
                              </span>
                              <span className="mt-0.5 block max-w-48 truncate text-[10px] text-gray-500">
                                {customer.phone || customer.email || "No contact details"}
                              </span>
                            </span>
                          </div>
                        </td>
                        <td>
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${accountTypeStyle(
                              customer.customerType,
                            )}`}
                          >
                            {labelForType(customer.customerType)}
                          </span>
                        </td>
                        <td>
                          <span className="font-mono text-[11px] font-semibold text-gray-800">
                            {formatMoney(customer.creditLimit)}
                          </span>
                          <span className="mt-0.5 block text-[10px] text-gray-400">
                            Configured limit
                          </span>
                        </td>
                        <td>
                          <StatusBadge status={customer.status} />
                        </td>
                        <td className="text-xs text-gray-500">
                          {customer.createdAt
                            ? new Date(customer.createdAt).toLocaleDateString()
                            : "—"}
                        </td>
                        <td className="text-right">
                          <PermissionGate permission="SALES_CREATE">
                            <button
                              type="button"
                              className="rounded-full border border-gray-200 px-3 py-1.5 text-[11px] font-semibold text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                              onClick={() => startEdit(customer)}
                            >
                              Edit
                            </button>
                          </PermissionGate>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex min-h-52 flex-col items-center justify-center px-6 py-8 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-lg text-gray-500">
                  ♙
                </span>
                <h2 className="mt-3 text-sm font-semibold text-gray-900">
                  No customers found
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Try another search or adjust the customer filters.
                </p>
              </div>
            )}
            {filteredCustomers.length > PAGE_SIZE && (
              <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-[11px] text-gray-500">
                <span>
                  Page {page} of {pageCount}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="rounded-md border border-gray-200 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={page === 1}
                    onClick={() => setPage((current) => current - 1)}
                  >
                    Previous
                  </button>
                  {Array.from({ length: pageCount }, (_, index) => index + 1)
                    .slice(Math.max(0, page - 2), page + 2)
                    .map((pageNumber) => (
                      <button
                        type="button"
                        key={pageNumber}
                        aria-current={pageNumber === page ? "page" : undefined}
                        className={`min-w-8 rounded-md border px-2 py-1.5 ${
                          pageNumber === page
                            ? "border-gray-950 bg-gray-950 text-white"
                            : "border-gray-200 hover:bg-gray-50"
                        }`}
                        onClick={() => setPage(pageNumber)}
                      >
                        {pageNumber}
                      </button>
                    ))}
                  <button
                    type="button"
                    className="rounded-md border border-gray-200 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={page === pageCount}
                    onClick={() => setPage((current) => current + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-[11px] text-gray-500 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-lime-400 align-middle" />
          Customer directory for POS and account management
        </span>
        <span>
          Credit limits shown are configured limits, not outstanding balances
        </span>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit Customer" : "New Customer"}
      >
        <ErrorMessage error={error} />
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Customer Code *</label>
            <input
              className="input"
              value={form.code}
              onChange={(event) =>
                setForm({ ...form, code: event.target.value })
              }
              required
            />
          </div>
          <div>
            <label className="label">Name *</label>
            <input
              className="input"
              value={form.name}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
              required
            />
          </div>
          <div>
            <label className="label">Phone</label>
            <input
              className="input"
              value={form.phone}
              onChange={(event) =>
                setForm({ ...form, phone: event.target.value })
              }
            />
          </div>
          <div>
            <label className="label">Email</label>
            <input
              className="input"
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm({ ...form, email: event.target.value })
              }
            />
          </div>
          <div>
            <label className="label">Customer Type</label>
            <select
              className="input"
              value={form.customerType}
              onChange={(event) =>
                setForm({ ...form, customerType: event.target.value })
              }
            >
              {CUSTOMER_TYPES.map((type) => (
                <option key={type} value={type}>
                  {labelForType(type)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Credit Limit</label>
            <input
              className="input"
              type="number"
              min="0"
              step="any"
              value={form.creditLimit}
              onChange={(event) =>
                setForm({ ...form, creditLimit: event.target.value })
              }
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Payment Terms</label>
            <input
              className="input"
              value={form.paymentTerms}
              onChange={(event) =>
                setForm({ ...form, paymentTerms: event.target.value })
              }
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Address</label>
            <textarea
              className="input"
              rows={3}
              value={form.address}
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
                value={form.status || "ACTIVE"}
                onChange={(event) =>
                  setForm({ ...form, status: event.target.value })
                }
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2 border-t pt-3 sm:col-span-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Saving..." : editing ? "Save Changes" : "Create Customer"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
