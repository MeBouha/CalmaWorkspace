import Link from "next/link";
import { Badge, Card, PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth-page";
import { CLIENT_TYPE_LABELS, ROLE_HOME, ROLE_LABELS } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import { format } from "date-fns";

export const metadata = { title: "Mon profil · Calma WorkSpace" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-gray-100 py-3 last:border-0 sm:flex-row sm:items-center sm:gap-4">
      <dt className="w-48 shrink-0 text-sm font-medium text-gray-500">{label}</dt>
      <dd className="text-sm text-gray-900">{children}</dd>
    </div>
  );
}

export default async function ProfilePage() {
  const user = await getCurrentUser();

  // The layout renders for everyone, so this page guards itself.
  if (!user) {
    return (
      <>
        <PageHeader title="Mon profil" />
        <Card>
          <p className="text-sm text-gray-700">Vous devez être connecté pour voir votre profil.</p>
          <Link href="/login" className="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline">
            Se connecter →
          </Link>
        </Card>
      </>
    );
  }

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true, createdAt: true, updatedAt: true, clientType: true, active: true },
  });

  const bookingCount = await prisma.booking.count({ where: { userId: user.id } });

  return (
    <>
      <PageHeader title="Mon profil" subtitle="Vos informations de compte Calma WorkSpace." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <dl>
            <Row label="Nom complet">{user.fullName}</Row>
            <Row label="Adresse e-mail">{account?.email ?? "—"}</Row>
            <Row label="Rôle">
              <Badge tone="brand">{ROLE_LABELS[user.role]}</Badge>
            </Row>
            {user.role === "CLIENT" && (
              <Row label="Profil client">
                {account?.clientType ? CLIENT_TYPE_LABELS[account.clientType] : "—"}
              </Row>
            )}
            <Row label="Statut du compte">
              <Badge tone={account?.active ? "green" : "gray"}>{account?.active ? "Actif" : "Inactif"}</Badge>
            </Row>
            <Row label="Membre depuis">
              {account?.createdAt ? format(account.createdAt, "dd/MM/yyyy") : "—"}
            </Row>
            {user.role === "CLIENT" && <Row label="Réservations">{bookingCount}</Row>}
          </dl>
        </Card>
        <Card>
          <h2 className="text-sm font-semibold text-brand-900">Raccourcis</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link href={ROLE_HOME[user.role]} className="text-brand-700 hover:underline">
                Mon espace →
              </Link>
            </li>
            {user.role === "CLIENT" && (
              <li>
                <Link href="/client/bookings" className="text-brand-700 hover:underline">
                  Mes réservations →
                </Link>
              </li>
            )}
            {user.role === "CLIENT" && (
              <li>
                <Link href="/client/availability" className="text-brand-700 hover:underline">
                  Chercher une salle →
                </Link>
              </li>
            )}
          </ul>
        </Card>
      </div>
    </>
  );
}
