import { RatesForm } from "@/components/RatesForm";
import { PageHeader } from "@/components/ui";
import { requirePageRole } from "@/lib/auth-page";
import { getRoomRates } from "@/lib/rates";

export const metadata = { title: "Tarifs · Calma WorkSpace" };

// US-10: the manager sets the hourly and daily rate for each room type.
export default async function RatesPage() {
  await requirePageRole(["MANAGER"]);
  const rates = await getRoomRates();
  return (
    <>
      <PageHeader title="Grille tarifaire" subtitle="Définissez le tarif horaire et journalier de chaque type de salle." />
      <RatesForm initial={rates} />
    </>
  );
}
