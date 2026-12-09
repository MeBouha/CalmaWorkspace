import Link from "next/link";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Card, PageHeader } from "@/components/ui";
import { requirePageRole } from "@/lib/auth-page";
import { getDashboardStats } from "@/lib/dashboard";
import { ROOM_TYPE_LABELS } from "@/lib/roles";
import { formatTND } from "@/lib/rates";

export const metadata = { title: "Tableau de bord · Calma WorkSpace" };

const PERIODS = [7, 30, 90] as const;
const DEFAULT_DAYS = 30;

function normalizeDays(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const days = Number(raw);
  return Number.isInteger(days) && days >= 1 && days <= 365 ? days : DEFAULT_DAYS;
}

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest} min`;
}

function StatCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card>
      <p className="text-sm font-medium text-gray-600">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-brand-900">{value}</p>
      <p className="mt-1 text-xs text-gray-500">{hint}</p>
    </Card>
  );
}

// B-04: manager pilots the center from occupancy, revenue and room demand.
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string | string[] }>;
}) {
  await requirePageRole(["MANAGER"]);
  const { days: daysParam } = await searchParams;
  const days = normalizeDays(daysParam);
  const stats = await getDashboardStats(days);

  const from = new Date(stats.period.from);
  const to = new Date(stats.period.to);

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        subtitle={`Du ${format(from, "d MMMM yyyy", { locale: fr })} au ${format(to, "d MMMM yyyy", {
          locale: fr,
        })}.`}
      />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <span className="text-sm text-gray-600">Période :</span>
        {PERIODS.map((p) => (
          <Link
            key={p}
            href={`/manager/dashboard?days=${p}`}
            aria-current={p === days ? "page" : undefined}
            className={
              p === days
                ? "rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white"
                : "rounded-lg border border-brand-200 bg-white px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50"
            }
          >
            {p} jours
          </Link>
        ))}
      </div>

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Taux d'occupation"
          value={`${stats.occupancyRate.toFixed(1).replace(".", ",")} %`}
          hint={`${formatDuration(stats.bookedMinutes)} réservées sur ${formatDuration(stats.availableMinutes)}`}
        />
        <StatCard
          label="Recettes"
          value={formatTND(stats.revenueMillimes)}
          hint="Réservations confirmées de la période"
        />
        <StatCard
          label="Réservations"
          value={String(stats.bookingCount)}
          hint="Réservations non annulées"
        />
        <StatCard
          label="Salles demandées"
          value={String(stats.mostRequestedRooms.length)}
          hint="Salles ayant reçu au moins une réservation"
        />
      </div>

      <h2 className="mb-3 text-lg font-semibold text-brand-900">Salles les plus demandées</h2>
      {stats.mostRequestedRooms.length === 0 ? (
        <Card>
          <p className="text-sm text-gray-600">Aucune réservation sur cette période.</p>
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Salles les plus demandées sur la période</caption>
            <thead className="border-b border-gray-200 bg-sand-50 text-gray-600">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Salle</th>
                <th scope="col" className="px-4 py-3 font-medium">Type</th>
                <th scope="col" className="px-4 py-3 font-medium">Réservations</th>
                <th scope="col" className="px-4 py-3 font-medium">Durée</th>
                <th scope="col" className="px-4 py-3 font-medium">Recettes</th>
              </tr>
            </thead>
            <tbody>
              {stats.mostRequestedRooms.map((room) => (
                <tr key={room.roomId} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-3 font-medium text-gray-900">{room.name}</td>
                  <td className="px-4 py-3 text-gray-700">{ROOM_TYPE_LABELS[room.type]}</td>
                  <td className="px-4 py-3 text-gray-700">{room.bookingCount}</td>
                  <td className="px-4 py-3 text-gray-700">{formatDuration(room.bookedMinutes)}</td>
                  <td className="px-4 py-3 font-medium text-brand-900">{formatTND(room.revenueMillimes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
