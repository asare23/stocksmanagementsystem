import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import ErrorMessage from "../components/ErrorMessage";

const FEATURES = [
  { icon: "↻", label: "Multi-branch Sync" },
  { icon: "▤", label: "Real-time Stock Ledger" },
  { icon: "⛨", label: "Role-Based Access" },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("admin@sms.local");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(email, password);
      navigate(location.state?.from?.pathname || "/", { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-brand-panel">
        <div className="relative flex items-center gap-3">
          <span className="relative flex h-9 w-9 items-center justify-center rounded-lg bg-lime-300 text-gray-950 shadow-[0_0_22px_rgba(190,242,100,0.16)]">
            <span className="absolute inset-[7px] rounded-full border-[1.5px] border-gray-950" />
            <span className="absolute left-[7px] right-[7px] top-1/2 border-t-[1.5px] border-gray-950" />
            <span className="absolute h-[7px] w-[7px] rounded-full border-[1.5px] border-gray-950 bg-lime-300" />
          </span>
          <div>
            <p className="text-sm font-bold tracking-wide">Axle</p>
            <p className="text-[9px] uppercase tracking-[0.16em] text-gray-400">
              Stock Management
            </p>
          </div>
        </div>

        <div className="relative my-auto max-w-xl py-12 lg:py-0">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.08] px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-lime-200">
            <span className="h-1.5 w-1.5 rounded-full bg-lime-300" />
            Enterprise SMS
          </span>
          <h1 className="mt-5 max-w-lg font-serif text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            Precision Inventory &amp; POS Control
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-6 text-gray-400">
            Unified multi-warehouse operations, automated stock ledger
            reconciliation, and real-time point-of-sale telemetry built for
            high-velocity retail.
          </p>
          <div className="mt-8 flex flex-wrap gap-2.5">
            {FEATURES.map((feature) => (
              <span
                key={feature.label}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.08] px-4 py-2.5 text-[11px] font-semibold text-gray-100"
              >
                <span className="text-sm text-lime-300" aria-hidden="true">
                  {feature.icon}
                </span>
                {feature.label}
              </span>
            ))}
          </div>
        </div>

        <footer className="relative flex items-center justify-between border-t border-white/[0.09] pt-4 text-[10px] text-gray-400">
          <span className="flex items-center gap-2">
            <span className="text-lime-300" aria-hidden="true">
              ▤
            </span>
            All systems operational
          </span>
          <span>Axle SMS · v1.2</span>
        </footer>
      </section>

      <section className="login-form-panel">
        <div className="w-full max-w-[420px]">
          <div className="mb-7">
            <h2 className="font-serif text-3xl font-bold tracking-tight text-gray-950">
              Welcome back
            </h2>
            <p className="mt-2 text-sm text-gray-500">
              Sign in to access Abossey Okai HQ &amp; Main Warehouse
            </p>
          </div>

          <ErrorMessage error={error} />

          <form onSubmit={submit} className="space-y-5">
            <div>
              <label
                className="mb-2 block text-xs font-semibold text-gray-800"
                htmlFor="login-email"
              >
                Email address
              </label>
              <div className="flex h-11 items-center gap-3 rounded-xl border border-gray-200 bg-white px-3.5 shadow-sm transition focus-within:border-lime-400 focus-within:ring-2 focus-within:ring-lime-100">
                <span className="text-sm text-gray-400" aria-hidden="true">
                  ✉
                </span>
                <input
                  id="login-email"
                  className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:ring-0"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label
                className="mb-2 block text-xs font-semibold text-gray-800"
                htmlFor="login-password"
              >
                Password
              </label>
              <div className="flex h-11 items-center gap-3 rounded-xl border border-gray-200 bg-white px-3.5 shadow-sm transition focus-within:border-lime-400 focus-within:ring-2 focus-within:ring-lime-100">
                <span className="text-sm text-gray-400" aria-hidden="true">
                  ▣
                </span>
                <input
                  id="login-password"
                  className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:ring-0"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  type="button"
                  className="rounded p-1 text-gray-400 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-500"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? "◉" : "◎"}
                </button>
              </div>
            </div>

            <button
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-lime-300 px-5 text-sm font-bold text-gray-950 shadow-sm transition hover:bg-lime-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={loading}
              type="submit"
            >
              {loading ? "Signing in..." : "Sign in"}
              {!loading && (
                <span className="text-base" aria-hidden="true">
                  →
                </span>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-xs leading-5 text-gray-400">
            Use your assigned account credentials to securely access your
            workspace.
          </p>
        </div>
      </section>
    </main>
  );
}
