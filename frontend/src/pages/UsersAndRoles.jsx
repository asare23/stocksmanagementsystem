import { useState } from "react";
import api from "../api/client";
import { useApi } from "../api/useApi";
import DataTable from "../components/DataTable";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import ErrorMessage from "../components/ErrorMessage";

const EMPTY_FORM = {
  fullName: "",
  email: "",
  password: "",
  roleId: "",
  branchId: "",
};

const roleLabel = (name = "") => name.replace(/_/g, " ");

function MetricCard({ label, value, note, icon, accent = false }) {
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

function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="flex min-w-0 overflow-hidden rounded-full border border-gray-200 bg-white shadow-sm">
      <span
        className="flex w-10 shrink-0 items-center justify-center border-r border-gray-200 text-sm text-gray-500"
        aria-hidden="true"
      >
        ⌕
      </span>
      <input
        className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-xs text-gray-900 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-brand-500"
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <button
          type="button"
          className="px-3 text-xs font-medium text-gray-500 hover:text-gray-900"
          onClick={() => onChange("")}
        >
          Clear
        </button>
      )}
    </div>
  );
}

function Users({
  users,
  roles,
  branches,
  loading,
  loadError,
  refetch,
}) {
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const filteredUsers = users.filter((user) => {
    const term = query.trim().toLowerCase();
    const matchesSearch =
      !term ||
      [
        user.fullName,
        user.email,
        user.role?.name,
        user.branch?.name,
        user.status,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    const matchesRole =
      !roleFilter && roleFilter !== "unassigned"
        ? true
        : roleFilter === "unassigned"
          ? !user.roleId && !user.role?.id
          : (user.roleId || user.role?.id) === roleFilter;
    return matchesSearch && matchesRole;
  });

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post("/users", form);
      setOpen(false);
      setForm(EMPTY_FORM);
      refetch();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: "fullName", header: "Name" },
    { key: "email", header: "Email" },
    {
      key: "role",
      header: "Role",
      render: (user) => (
        <span className="rounded-full bg-gray-100 px-2 py-1 text-[10px] font-semibold text-gray-700">
          {roleLabel(user.role?.name || "UNASSIGNED")}
        </span>
      ),
    },
    {
      key: "branch",
      header: "Branch",
      render: (user) => user.branch?.name || "—",
    },
    {
      key: "status",
      header: "Status",
      render: (user) => <StatusBadge status={user.status} />,
    },
  ];

  return (
    <>
      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="grid gap-2 border-b border-gray-100 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-[minmax(230px,1fr)_minmax(150px,0.65fr)_auto]">
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder="Search by name, email, or role..."
          />
          <select
            className="input rounded-full"
            aria-label="Filter users by role"
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
          >
            <option value="">All Roles</option>
            <option value="unassigned">Unassigned</option>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {roleLabel(role.name)}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn-primary whitespace-nowrap px-4 text-xs"
            onClick={() => {
              setOpen(true);
              setForm({ ...EMPTY_FORM });
              setError(null);
            }}
          >
            + New User
          </button>
        </div>

        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <ErrorMessage error={loadError} />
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
            Loading users...
          </div>
        ) : (
          <>
            <DataTable
              rows={filteredUsers}
              columns={columns}
              emptyLabel="No users match your search or role filter."
            />
            <div className="flex items-center justify-between gap-3 border-t border-gray-100 bg-gray-50 px-4 py-2 text-[11px] text-gray-500">
              <span className="flex items-center gap-2">
                <span className="inline-block h-2 w-2 rounded-full bg-lime-500" />
                Role-based access control is enforced
              </span>
              <span>
                Showing {filteredUsers.length} of {users.length} users
              </span>
            </div>
          </>
        )}
      </section>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New User"
      >
        <ErrorMessage error={error} />
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="label" htmlFor="user-full-name">
              Full Name *
            </label>
            <input
              id="user-full-name"
              className="input"
              required
              value={form.fullName}
              onChange={(event) =>
                setForm({ ...form, fullName: event.target.value })
              }
            />
          </div>
          <div>
            <label className="label" htmlFor="user-email">
              Email *
            </label>
            <input
              id="user-email"
              className="input"
              type="email"
              required
              value={form.email}
              onChange={(event) =>
                setForm({ ...form, email: event.target.value })
              }
            />
          </div>
          <div>
            <label className="label" htmlFor="user-password">
              Password *
            </label>
            <input
              id="user-password"
              className="input"
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(event) =>
                setForm({ ...form, password: event.target.value })
              }
            />
          </div>
          <div>
            <label className="label" htmlFor="user-role">
              Role *
            </label>
            <select
              id="user-role"
              className="input"
              required
              value={form.roleId}
              onChange={(event) =>
                setForm({ ...form, roleId: event.target.value })
              }
            >
              <option value="">-- select --</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {roleLabel(role.name)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="user-branch">
              Branch
            </label>
            <select
              id="user-branch"
              className="input"
              value={form.branchId}
              onChange={(event) =>
                setForm({ ...form, branchId: event.target.value })
              }
            >
              <option value="">-- none --</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 border-t pt-2">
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
              disabled={saving}
            >
              {saving ? "Saving..." : "Create User"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

function Roles({ roles, loading, loadError, refetch }) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const filteredRoles = roles.filter((role) =>
    [role.name, role.description, ...(role.permissions || [])]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(term)),
  );

  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="border-b border-gray-100 p-3 sm:p-4">
        <SearchBox
          value={query}
          onChange={setQuery}
          placeholder="Search roles or permissions..."
        />
      </div>
      {loadError ? (
        <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <ErrorMessage error={loadError} />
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
          Loading roles...
        </div>
      ) : (
        <>
          <DataTable
            rows={filteredRoles}
            columns={[
              {
                key: "name",
                header: "Role",
                render: (role) => (
                  <span className="rounded-full bg-gray-100 px-2 py-1 text-[10px] font-semibold text-gray-700">
                    {roleLabel(role.name)}
                  </span>
                ),
              },
              {
                key: "description",
                header: "Description",
                render: (role) => role.description || "—",
              },
              {
                key: "permissions",
                header: "Permissions",
                render: (role) => (
                  <span
                    className="block max-w-[32rem] truncate text-xs text-gray-600"
                    title={(role.permissions || []).join(", ")}
                  >
                    {(role.permissions || []).join(", ") || "No permissions"}
                  </span>
                ),
              },
            ]}
            emptyLabel="No roles match your search."
          />
          <div className="flex items-center justify-end border-t border-gray-100 bg-gray-50 px-4 py-2 text-[11px] text-gray-500">
            Showing {filteredRoles.length} of {roles.length} roles
          </div>
        </>
      )}
    </section>
  );
}

export default function UsersAndRoles() {
  const [tab, setTab] = useState("users");
  const { data: userData, loading: usersLoading, error: usersError, refetch } =
    useApi("/users");
  const { data: roleData, loading: rolesLoading, error: rolesError, refetch: refetchRoles } =
    useApi("/roles");
  const { data: branchData } = useApi("/branches");

  const users = userData?.data || [];
  const roles = roleData?.data || [];
  const branches = branchData?.data || [];
  const activeUsers = users.filter((user) => user.status === "ACTIVE").length;
  const assignedBranches = new Set(
    users.map((user) => user.branchId).filter(Boolean),
  ).size;
  const activePercent = users.length
    ? Math.round((activeUsers / users.length) * 100)
    : 0;
  const activeNote =
    users.length === 0
      ? "No accounts to assess"
      : activeUsers === users.length
      ? "All accounts active"
      : `${users.length - activeUsers} account(s) need attention`;

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-lg text-lime-300 shadow-sm">
            ◉
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
                Users &amp; Roles
              </h1>
              <span className="rounded-full bg-lime-100 px-2.5 py-1 text-[10px] font-semibold text-lime-800">
                Access Control
              </span>
            </div>
            <p className="mt-1 text-xs text-gray-500 sm:text-sm">
              Manage team accounts and role-based permissions.
            </p>
          </div>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Total Users"
          value={usersLoading ? "—" : users.length}
          note={`${activeUsers} active accounts`}
          icon="♙"
        />
        <MetricCard
          label="Active Roles"
          value={rolesLoading ? "—" : roles.length}
          note="RBAC configured"
          icon="⛨"
        />
        <MetricCard
          label="Branch Coverage"
          value={assignedBranches}
          note="Branches with assigned users"
          icon="⌂"
        />
        <MetricCard
          label="Security Status"
          value={`${activePercent}%`}
          note={activeNote}
          icon="✓"
          accent={activePercent === 100 && users.length > 0}
        />
      </div>

      <nav
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-gray-200 bg-gray-100 p-1"
        aria-label="User management sections"
      >
        {[
          { key: "users", label: "Users" },
          { key: "roles", label: "Roles & Permissions" },
        ].map((item) => (
          <button
            type="button"
            key={item.key}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition ${
              tab === item.key
                ? "bg-gray-950 text-white shadow-sm"
                : "text-gray-600 hover:bg-white hover:text-gray-900"
            }`}
            aria-pressed={tab === item.key}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === "users" ? (
        <Users
          users={users}
          roles={roles}
          branches={branches}
          loading={usersLoading}
          loadError={usersError}
          refetch={refetch}
        />
      ) : (
        <Roles
          roles={roles}
          loading={rolesLoading}
          loadError={rolesError}
          refetch={refetchRoles}
        />
      )}
    </div>
  );
}
