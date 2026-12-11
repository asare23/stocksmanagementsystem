import { useState } from "react";
import MasterDataPage from "../components/MasterDataPage";
import { useApi } from "../api/useApi";

const createButtonClassName =
  "inline-flex items-center justify-center rounded-lg bg-lime-300 px-4 py-2 text-sm font-semibold text-gray-950 shadow-sm transition-colors hover:bg-lime-400 focus:outline-none focus:ring-2 focus:ring-lime-300 focus:ring-offset-2";

function LocationMetric({ label, value, note, mark, loading }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-gray-500">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-gray-950">
            {loading ? "—" : value}
          </p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-lime-100 text-xs font-bold tracking-wide text-lime-800">
          {mark}
        </span>
      </div>
      <p className="mt-2 text-xs text-gray-500">{note}</p>
    </div>
  );
}

export default function Warehouses() {
  const [tab, setTab] = useState("branches");
  const {
    data: branches,
    loading: branchesLoading,
    error: branchesError,
    refetch: refetchBranches,
  } = useApi("/branches");
  const {
    data: warehouses,
    loading: warehousesLoading,
    error: warehousesError,
    refetch: refetchWarehouses,
  } = useApi("/warehouses");
  const branchRows = branches?.data || [];
  const warehouseRows = warehouses?.data || [];
  const branchCount = branchRows.length;
  const warehouseCount = warehouseRows.length;
  const activeBranchCount = branchRows.filter(
    (branch) => branch.status === "ACTIVE",
  ).length;
  const activeWarehouseCount = warehouseRows.filter(
    (warehouse) => warehouse.status === "ACTIVE",
  ).length;
  const locationsLoading =
    branchesLoading ||
    warehousesLoading ||
    Boolean(branchesError) ||
    Boolean(warehousesError);
  const locationCount = branchCount + warehouseCount;

  const statusColumn = {
    key: "status",
    header: "Status",
    render: (row) => {
      const active = row.status === "ACTIVE";
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            active ? "bg-lime-100 text-lime-800" : "bg-gray-100 text-gray-600"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              active ? "bg-lime-600" : "bg-gray-400"
            }`}
          />
          {row.status || "Unknown"}
        </span>
      );
    },
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-950 text-lg text-lime-300 shadow-sm">
            ◈
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime-700">
              Locations
            </p>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
              Stores, Branches &amp; Warehouses
            </h1>
            <p className="mt-1 text-xs text-gray-500 sm:text-sm">
              Manage your physical locations and warehouse network.
            </p>
          </div>
        </div>
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-lime-200 bg-lime-50 px-3 py-1.5 text-xs font-medium text-lime-800">
          <span className="h-2 w-2 rounded-full bg-lime-500" />
          Location network
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <LocationMetric
          label="Branches"
          value={branchCount}
          note={
            branchesError
              ? "Unable to load branch summary"
              : `${activeBranchCount} active locations`
          }
          mark="BR"
          loading={branchesLoading || Boolean(branchesError)}
        />
        <LocationMetric
          label="Warehouses"
          value={warehouseCount}
          note={
            warehousesError
              ? "Unable to load warehouse summary"
              : `${activeWarehouseCount} active warehouses`
          }
          mark="WH"
          loading={warehousesLoading || Boolean(warehousesError)}
        />
        <LocationMetric
          label="Total facilities"
          value={locationCount}
          note={
            branchesError || warehousesError
              ? "Some location totals are unavailable"
              : "Across your store network"
          }
          mark="ALL"
          loading={locationsLoading}
        />
      </div>

      {(branchesError || warehousesError) && (
        <div
          className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between"
          role="alert"
        >
          <span>Some location totals could not be loaded.</span>
          <button
            type="button"
            className="w-fit font-semibold underline underline-offset-2 hover:text-amber-700"
            onClick={() => {
              if (branchesError) refetchBranches();
              if (warehousesError) refetchWarehouses();
            }}
          >
            Retry
          </button>
        </div>
      )}

      <div
        className="inline-flex rounded-xl border border-gray-200 bg-gray-100 p-1"
        role="tablist"
        aria-label="Location type"
      >
        {[
          {
            id: "branches",
            label: "Branches",
            count: branchCount,
            loading: branchesLoading || Boolean(branchesError),
          },
          {
            id: "warehouses",
            label: "Warehouses",
            count: warehouseCount,
            loading: warehousesLoading || Boolean(warehousesError),
          },
        ].map((item) => {
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-500 ${
                selected
                  ? "bg-white text-gray-950 shadow-sm"
                  : "text-gray-500 hover:text-gray-800"
              }`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  selected
                    ? "bg-lime-100 text-lime-800"
                    : "bg-gray-200 text-gray-600"
                }`}
              >
                {item.loading ? "—" : item.count}
              </span>
            </button>
          );
        })}
      </div>

      {tab === "branches" ? (
        <MasterDataPage
          title="Branch"
          createButtonClassName={createButtonClassName}
          hideTitle
          showSearch
          statusFilterEnabled
          searchPlaceholder="Search branch name, code or address..."
          endpoint="/branches"
          columns={[
            {
              key: "code",
              header: "Code",
              render: (row) => (
                <span className="rounded-md bg-gray-100 px-2 py-1 font-mono text-xs font-semibold text-gray-700">
                  {row.code}
                </span>
              ),
            },
            {
              key: "name",
              header: "Name",
              render: (row) => (
                <span className="font-semibold text-gray-900">{row.name}</span>
              ),
            },
            { key: "address", header: "Address" },
            statusColumn,
          ]}
          fields={[
            { name: "code", label: "Branch Code", required: true },
            { name: "name", label: "Branch Name", required: true },
            { name: "address", label: "Address", type: "textarea" },
          ]}
        />
      ) : (
        <MasterDataPage
          title="Warehouse"
          createButtonClassName={createButtonClassName}
          hideTitle
          showSearch
          statusFilterEnabled
          searchPlaceholder="Search warehouse, code or branch..."
          endpoint="/warehouses"
          columns={[
            {
              key: "code",
              header: "Code",
              render: (row) => (
                <span className="rounded-md bg-gray-100 px-2 py-1 font-mono text-xs font-semibold text-gray-700">
                  {row.code}
                </span>
              ),
            },
            {
              key: "name",
              header: "Name",
              render: (row) => (
                <span className="font-semibold text-gray-900">{row.name}</span>
              ),
            },
            {
              key: "branchId",
              header: "Branch",
              render: (r) =>
                branches?.data?.find((b) => b.id === r.branchId)?.name ||
                r.branchId,
            },
            statusColumn,
          ]}
          fields={[
            { name: "code", label: "Warehouse Code", required: true },
            { name: "name", label: "Warehouse Name", required: true },
            {
              name: "branchId",
              label: "Branch",
              type: "select",
              required: true,
              options: (branches?.data || []).map((b) => ({
                value: b.id,
                label: b.name,
              })),
            },
            { name: "location", label: "Location" },
          ]}
        />
      )}
    </div>
  );
}
