"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import axios from "axios";
import { Building2, Users, ClipboardList, CalendarCheck } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const DASHBOARD_API = "/api/admin/dashboard";

type RevenuePoint = { month: string; amount: number };

type DashboardData = {
  clinic?: number;
  users?: number;
  pendingClinics?: number;
  bookings?: number;
  revenue?: RevenuePoint[];
};

const rupees = (value: number) => `₹${value.toLocaleString("en-IN")}`;

// Short form for axis ticks so large amounts (₹12,50,000 -> ₹12.5L) don't get cut off
const compactFormatter = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const rupeesCompact = (value: number) => `₹${compactFormatter.format(value)}`;

const stats = [
  { label: "Total Clinics", key: "clinic", icon: Building2 },
  { label: "Total Users", key: "users", icon: Users },
  { label: "Pending Requests", key: "pendingClinics", icon: ClipboardList },
  { label: "Total Bookings", key: "bookings", icon: CalendarCheck },
] as const;

export default function Page() {
  const { getToken } = useAuth();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchDashboard() {
      setLoading(true);
      setError("");
      try {
        const token = await getToken();
        if (!token) {
          setError("You are signed out. Please sign in again.");
          return;
        }
        const { data } = await axios.get(DASHBOARD_API, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        setDashboard(data?.dashboard ?? data ?? {});
      } catch (err) {
        if (axios.isCancel(err)) return; // component unmounted, ignore
        console.error(err);
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        setError(
          status === 401 || status === 403
            ? "You do not have permission to view the dashboard."
            : "Could not load dashboard stats. Please try again."
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    fetchDashboard();
    return () => controller.abort();
    // getToken from Clerk is not guaranteed to be referentially stable, so it is
    // intentionally left out to avoid refetch loops. reloadKey drives manual retries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  // "..." while loading, "-" if the API did not send that number
  function display(value: number | undefined) {
    if (loading) return "...";
    return typeof value === "number" ? value.toLocaleString("en-IN") : "-";
  }

  const chartData = useMemo(
    () =>
      stats.map(({ label, key }) => ({
        name: label.replace("Total ", ""),
        value: Number(dashboard?.[key]) || 0,
      })),
    [dashboard]
  );

  const revenue = useMemo(
    () => (dashboard?.revenue ?? []).map((p) => ({ month: p.month, amount: Number(p.amount) || 0 })),
    [dashboard]
  );
  const totalRevenue = useMemo(() => revenue.reduce((sum, p) => sum + p.amount, 0), [revenue]);

  return (
    <div className="space-y-6" aria-busy={loading}>
      <h1 className="text-2xl font-bold text-gray-800">Admin Dashboard</h1>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50/80 px-4 py-2.5 text-sm text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            disabled={loading}
            className="rounded-lg border border-red-300 px-3 py-1 font-medium hover:bg-red-100 disabled:opacity-50"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, key, icon: Icon }) => (
          <div key={key} className="flex items-center gap-4 rounded-xl border bg-white p-5">
            <div className="rounded-lg bg-purple-50 p-3 text-purple-600">
              <Icon size={22} aria-hidden="true" />
            </div>
            <div>
              <p className="text-2xl font-bold">{display(dashboard?.[key])}</p>
              <p className="text-sm text-gray-500">{label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border bg-white p-5">
        <h2 className="mb-4 text-lg font-semibold text-gray-800">Overview</h2>
        {loading ? (
          <p className="py-16 text-center text-sm text-gray-500">Loading...</p>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: "rgba(147, 51, 234, 0.08)" }} />
                <Bar dataKey="value" name="Count" fill="#9333ea" radius={[6, 6, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="rounded-xl border bg-white p-5">
        <div className="mb-4 flex items-end justify-between gap-4">
          <h2 className="text-lg font-semibold text-gray-800">Revenue</h2>
          {revenue.length > 0 && (
            <p className="text-sm text-gray-500">
              Total <span className="text-lg font-bold text-gray-800">{rupees(totalRevenue)}</span>
            </p>
          )}
        </div>

        {revenue.length === 0 ? (
          <p className="py-16 text-center text-sm text-gray-500">
            {loading ? "Loading..." : error ? "Revenue unavailable." : "No revenue data yet."}
          </p>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenue} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#9333ea" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#9333ea" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={(v) => rupeesCompact(Number(v))} tickLine={false} axisLine={false} width={64} />
                <Tooltip formatter={(v) => [rupees(Number(v)), "Revenue"]} />
                <Area type="monotone" dataKey="amount" stroke="#9333ea" strokeWidth={2} fill="url(#revenueFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}