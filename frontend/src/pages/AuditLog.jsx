import { useMemo, useState } from "react";
import { useApi } from "../api/useApi";
import DataTable from "../components/DataTable";
import ErrorMessage from "../components/ErrorMessage";

const PAGE_SIZE = 12;

const localDateValue = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const actionStyle = (action = "") => {
  if (action.includes("CREATE")) return "bg-lime-200 text-lime-950";
  if (action.includes("UPDATE")) return "bg-yellow-100 text-yellow-900";
  if (action.includes("DELETE") || action.includes("REVERSE"))
    return "bg-red-100 text-red-800";
  if (action.includes("LOGIN")) return "bg-gray-100 text-gray-700";
  return "bg-gray-100 text-gray-700";
};

const csvEscape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;

export default function AuditLog() {
  const { data, loading, error, refetch } = useApi("/audit-logs");
  const [query, setQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [page, setPage] = useState(1);

  const events = data?.data || [];
  const actions = [...new Set(events.map((event) => event.action).filter(Boolean))].sort();
  const entities = [
    ...new Set(events.map((event) => event.entityType).filter(Boolean)),
  ].sort();
  const filteredEvents = useMemo(() => {
    const term = query.trim().toLowerCase();
    return events.filter((event) => {
      const matchesSearch =
        !term ||
        [
          event.action,
          event.user?.fullName || "System",
          event.entityType,
          event.entityId,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term));
      const matchesAction = !actionFilter || event.action === actionFilter;
      const matchesEntity = !entityFilter || event.entityType === entityFilter;
      const matchesDate =
        !dateFilter ||
        (event.createdAt &&
          localDateValue(new Date(event.createdAt)) === dateFilter);
      return matchesSearch && matchesAction && matchesEntity && matchesDate;
    });
  }, [events, query, actionFilter, entityFilter, dateFilter]);

  const pageCount = Math.max(1, Math.ceil(filteredEvents.length / PAGE_SIZE));
  const pageEvents = filteredEvents.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  const exportCsv = () => {
    const rows = [
      ["Time", "User", "Action", "Entity", "Entity ID"],
      ...filteredEvents.map((event) => [
        event.createdAt ? new Date(event.createdAt).toLocaleString() : "",
        event.user?.fullName || "System",
        event.action,
        event.entityType,
        event.entityId,
      ]),
    ];
    const csv = rows.map((row) => row.map(csvEscape).join(",")).join("\r\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "audit-log.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const updateFilter = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

  const columns = [
    {
      key: "createdAt",
      header: "Time",
      render: (event) =>
        event.createdAt ? new Date(event.createdAt).toLocaleString() : "—",
    },
    {
      key: "user",
      header: "User",
      render: (event) => event.user?.fullName || "System",
    },
    {
      key: "action",
      header: "Action",
      render: (event) => (
        <span
          className={`inline-flex max-w-full rounded-full px-2 py-1 text-[10px] font-semibold ${actionStyle(event.action || "")}`}
        >
          {event.action || "Unknown"}
        </span>
      ),
    },
    { key: "entityType", header: "Entity" },
    {
      key: "entityId",
      header: "Entity ID",
      render: (event) => (
        <span
          className="block max-w-[15rem] truncate font-mono text-[10px] text-gray-500"
          title={event.entityId || ""}
        >
          {event.entityId || "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-lg text-lime-300 shadow-sm">
            ≡
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
                Audit Log
              </h1>
              <span className="rounded-full bg-lime-100 px-2.5 py-1 text-[10px] font-semibold text-lime-800">
                Activity Trail
              </span>
            </div>
            <p className="mt-1 text-xs text-gray-500 sm:text-sm">
              Review account and system activity across your organization.
            </p>
          </div>
        </div>
      </header>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="audit-log-filter-bar">
          <div className="flex min-w-0 overflow-hidden rounded-full border border-gray-200 bg-gray-50 shadow-sm">
            <span
              className="flex w-8 shrink-0 items-center justify-center border-r border-gray-200 text-sm text-gray-500"
              aria-hidden="true"
            >
              ⌕
            </span>
            <input
              className="min-w-0 flex-1 border-0 bg-transparent px-2 py-1.5 text-[11px] text-gray-900 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-brand-500"
              type="search"
              aria-label="Search audit log"
              placeholder="Search action, user, or entity..."
              value={query}
              onChange={(event) =>
                updateFilter(setQuery)(event.target.value)
              }
            />
            {query && (
              <button
                type="button"
                className="px-2 text-[10px] font-medium text-gray-500 hover:text-gray-900"
                onClick={() => updateFilter(setQuery)("")}
              >
                Clear
              </button>
            )}
          </div>
          <select
            className="input min-w-0 rounded-full px-2 py-1.5 text-[11px]"
            aria-label="Filter by action"
            value={actionFilter}
            onChange={(event) =>
              updateFilter(setActionFilter)(event.target.value)
            }
          >
            <option value="">All Actions</option>
            {actions.map((action) => (
              <option key={action} value={action}>
                {action.replace(/_/g, " ")}
              </option>
            ))}
          </select>
          <select
            className="input min-w-0 rounded-full px-2 py-1.5 text-[11px]"
            aria-label="Filter by entity"
            value={entityFilter}
            onChange={(event) =>
              updateFilter(setEntityFilter)(event.target.value)
            }
          >
            <option value="">All Entities</option>
            {entities.map((entity) => (
              <option key={entity} value={entity}>
                {entity}
              </option>
            ))}
          </select>
          <input
            className="input min-w-0 rounded-full px-2 py-1.5 text-[11px]"
            type="date"
            aria-label="Filter audit log by date"
            value={dateFilter}
            onChange={(event) =>
              updateFilter(setDateFilter)(event.target.value)
            }
          />
          <button
            type="button"
            className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-gray-950 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!filteredEvents.length || loading}
            onClick={exportCsv}
          >
            ↓ Export Log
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
            Loading audit activity...
          </div>
        ) : (
          <>
            <DataTable
              rows={pageEvents}
              columns={columns}
              emptyLabel="No audit events match the selected filters."
            />
            <div className="flex flex-col gap-2 border-t border-gray-100 bg-gray-50 px-4 py-2 text-[11px] text-gray-500 sm:flex-row sm:items-center sm:justify-between">
              <span className="flex items-center gap-2">
                <span className="text-lime-700" aria-hidden="true">
                  ◈
                </span>
                Audit activity is recorded for traceability
              </span>
              <div className="flex items-center justify-end gap-2">
                <span>
                  Showing {pageEvents.length} of {filteredEvents.length} events
                </span>
                <button
                  type="button"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-100 disabled:opacity-40"
                  aria-label="Previous page"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                >
                  ‹
                </button>
                <span className="min-w-7 rounded-md bg-gray-950 px-2 py-1 text-center font-semibold text-white">
                  {page}
                </span>
                <button
                  type="button"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-100 disabled:opacity-40"
                  aria-label="Next page"
                  disabled={page >= pageCount}
                  onClick={() => setPage((current) => current + 1)}
                >
                  ›
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
