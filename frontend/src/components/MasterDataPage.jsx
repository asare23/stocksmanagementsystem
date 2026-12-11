import { useState } from "react";
import api from "../api/client";
import { useApi } from "../api/useApi";
import DataTable from "./DataTable";
import Modal from "./Modal";
import ErrorMessage from "./ErrorMessage";

// fields: [{ name, label, type: 'text'|'number'|'select'|'textarea', options?: [{value,label}], required? }]
export default function MasterDataPage({
  title,
  endpoint,
  columns,
  fields,
  canWrite = true,
  createButtonClassName = "btn-primary",
  hideTitle = false,
  showSearch = false,
  statusFilterEnabled = false,
  searchPlaceholder = "Search records...",
}) {
  const { data, loading, refetch } = useApi(endpoint);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const openCreate = () => {
    setEditing(null);
    setForm({});
    setError(null);
    setOpen(true);
  };
  const openEdit = (row) => {
    setEditing(row);
    setForm(row);
    setError(null);
    setOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = { ...form };
      fields.forEach((f) => {
        if (
          f.type === "number" &&
          payload[f.name] !== undefined &&
          payload[f.name] !== ""
        ) {
          payload[f.name] = Number(payload[f.name]);
        }
      });
      if (editing) {
        await api.put(`${endpoint}/${editing.id}`, payload);
      } else {
        await api.post(endpoint, payload);
      }
      setOpen(false);
      refetch();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const allRows = data?.data || [];
  const normalizedQuery = query.trim().toLowerCase();
  const rows = allRows.filter((row) => {
    const statusMatches =
      !statusFilterEnabled || !statusFilter || row.status === statusFilter;
    const searchMatches =
      !normalizedQuery ||
      JSON.stringify(row).toLowerCase().includes(normalizedQuery);
    return statusMatches && searchMatches;
  });

  return (
    <div className="space-y-4">
      {!hideTitle && (
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">{title}</h1>
          {canWrite && (
            <button className={createButtonClassName} onClick={openCreate}>
              + New
            </button>
          )}
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        {(showSearch || statusFilterEnabled || (hideTitle && canWrite)) && (
          <div className="flex flex-col gap-3 border-b border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between">
            {showSearch ? (
              <div className="flex w-full overflow-hidden rounded-md border border-gray-300 bg-white shadow-sm sm:max-w-md">
                <span className="flex w-10 shrink-0 items-center justify-center border-r border-gray-200 bg-gray-50 text-base text-gray-500" aria-hidden="true">
                  &#8981;
                </span>
                <input
                  className="min-w-0 flex-1 border-0 px-3 py-2 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-brand-500"
                  placeholder={searchPlaceholder}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            ) : (
              <div />
            )}
            <div className="grid grid-cols-2 gap-2 sm:flex">
              {statusFilterEnabled && (
                <select
                  className="input sm:w-40"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by status"
                >
                  <option value="">All status</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              )}
              {hideTitle && canWrite && (
                <button className={createButtonClassName} onClick={openCreate}>
                  <span className="mr-1 text-base leading-none">+</span>
                  New {title.endsWith("s") ? title.slice(0, -1) : title}
                </button>
              )}
            </div>
          </div>
        )}
        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">
            Loading...
          </div>
        ) : (
          <DataTable
            columns={columns}
            rows={rows}
            onRowClick={canWrite ? openEdit : undefined}
          />
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${title}` : `New ${title}`}
      >
        <ErrorMessage error={error} />
        <form onSubmit={submit} className="space-y-3">
          {fields.map((f) => (
            <div key={f.name}>
              <label className="label">
                {f.label}
                {f.required && " *"}
              </label>
              {f.type === "select" ? (
                <select
                  className="input"
                  value={form[f.name] ?? ""}
                  required={f.required}
                  onChange={(e) =>
                    setForm({ ...form, [f.name]: e.target.value })
                  }
                >
                  <option value="">-- select --</option>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea
                  className="input"
                  rows={3}
                  value={form[f.name] ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, [f.name]: e.target.value })
                  }
                />
              ) : (
                <input
                  className="input"
                  type={f.type || "text"}
                  step={f.type === "number" ? "any" : undefined}
                  value={form[f.name] ?? ""}
                  required={f.required}
                  onChange={(e) =>
                    setForm({ ...form, [f.name]: e.target.value })
                  }
                />
              )}
            </div>
          ))}
          <div className="flex justify-end gap-2 pt-2">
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
