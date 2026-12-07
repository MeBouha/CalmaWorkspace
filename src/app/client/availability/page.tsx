import { AvailabilitySearch } from "@/components/AvailabilitySearch";
import { PageHeader } from "@/components/ui";
import { getCenterSettings } from "@/lib/settings";

export const metadata = { title: "Disponibilités — Calma WorkSpace" };

export default async function AvailabilityPage() {
  const s = await getCenterSettings();
  return (
    <>
      <PageHeader
        title="Réserver une salle"
        subtitle="Choisissez la nature, la date, l'heure, la durée et le nombre de participants. Le prix s'affiche avant confirmation."
      />
      <AvailabilitySearch
        rules={{
          openingTime: s.openingTime,
          closingTime: s.closingTime,
          maxDurationMinutes: s.maxDurationMinutes,
          bufferMinutes: s.bufferMinutes,
        }}
      />
    </>
  );
}
