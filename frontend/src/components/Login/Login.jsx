import { useEffect, useState } from "react";
import { Headset, LoaderCircle, LogIn, Lock } from "lucide-react";
import { useAuth } from "../../auth/authContext";

// Demo accounts are only shown when VITE_DEMO_MODE=true
const showDemo = import.meta.env.VITE_DEMO_MODE === "true";
const DEMO_PASSWORD = "HelpDeskDemo1";

const demoAccounts = [
  { label: "Admin", email: "alex.morgan@example.test", note: "Full access" },
  { label: "IT Agent", email: "priya.shah@example.test", note: "Manage tickets" },
  { label: "Requester", email: "sara.lopez@example.test", note: "Own tickets only" },
];

// 875 seconds -> "14:35"
function formatCountdown(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Lock countdown: the server says how many seconds are left, we count down on screen
  const [lockedUntil, setLockedUntil] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [attemptsLeft, setAttemptsLeft] = useState(null);

  useEffect(() => {
    if (!lockedUntil) return undefined;

    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);

      if (current >= lockedUntil) {
        setLockedUntil(null);
        setAttemptsLeft(null);
        setError("");
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [lockedUntil]);

  const secondsLeft = lockedUntil ? Math.max(0, Math.ceil((lockedUntil - now) / 1000)) : 0;
  const locked = secondsLeft > 0;

  async function handleSubmit(event) {
    event.preventDefault();

    if (locked) return;

    setError("");
    setSubmitting(true);

    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);

      const seconds = err.data?.retry_after_seconds;

      if (typeof seconds === "number" && seconds > 0) {
        const current = Date.now();
        setNow(current);
        setLockedUntil(current + seconds * 1000);
      }

      setAttemptsLeft(
        typeof err.data?.attempts_remaining === "number" ? err.data.attempts_remaining : null,
      );
    }
  }

  function fillDemo(account) {
    setEmail(account.email);
    setPassword(DEMO_PASSWORD);
    setError("");
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100";

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-5">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-3">
          <div className="rounded-xl bg-blue-600 p-2.5 text-white">
            <Headset size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">HelpDesk Pro</h1>
            <p className="text-xs text-slate-500">Support Center</p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div>
            <h2 className="text-lg font-semibold text-slate-800">Sign in</h2>
            <p className="mt-1 text-sm text-slate-500">
              Use your account to report and track IT issues.
            </p>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={locked}
              autoComplete="username"
              placeholder="name@company.com"
              className={inputClass}
            />
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={locked}
              autoComplete="current-password"
              className={inputClass}
            />
          </div>

          {locked ? (
            <div
              role="alert"
              className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-center"
            >
              <div className="flex items-center justify-center gap-2 text-sm font-medium text-amber-800">
                <Lock size={16} />
                Too many failed attempts
              </div>

              <p
                className="mt-2 text-3xl font-bold tabular-nums text-amber-900"
                aria-label={`${secondsLeft} seconds remaining`}
              >
                {formatCountdown(secondsLeft)}
              </p>

              <p className="mt-1 text-xs text-amber-700">
                Sign-in is locked. You can try again when the timer reaches 00:00.
              </p>
            </div>
          ) : (
            <>
              {error && (
                <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              {attemptsLeft !== null && attemptsLeft > 0 && attemptsLeft <= 3 && (
                <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                  {attemptsLeft} {attemptsLeft === 1 ? "attempt" : "attempts"} left before
                  sign-in is temporarily locked.
                </div>
              )}
            </>
          )}

          <button
            type="submit"
            disabled={submitting || locked}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <LoaderCircle size={17} className="animate-spin" />
                Signing in...
              </>
            ) : locked ? (
              <>
                <Lock size={17} />
                Locked
              </>
            ) : (
              <>
                <LogIn size={17} />
                Sign in
              </>
            )}
          </button>
        </form>

        {showDemo && (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-white/60 p-4">
            <p className="text-sm font-medium text-slate-700">Try a demo account</p>
            <p className="mt-1 text-xs text-slate-500">
              Click one to fill in the form. This site only contains fictional data.
            </p>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {demoAccounts.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  disabled={locked}
                  onClick={() => fillDemo(account)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-left hover:border-blue-400 disabled:opacity-50"
                >
                  <span className="block text-sm font-medium text-slate-800">
                    {account.label}
                  </span>
                  <span className="block text-xs text-slate-500">{account.note}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
