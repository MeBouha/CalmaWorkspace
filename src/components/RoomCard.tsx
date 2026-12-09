import { Badge, Button, Card } from "./ui";
import { ROOM_TYPE_LABELS } from "@/lib/roles";
import { formatTND } from "@/lib/rates";
import type { RoomDTO } from "@/lib/rooms";

export type RoomSearchResult = RoomDTO & {
  totalMillimes: number;
  discountMillimes?: number;
  subscriptionApplied?: boolean;
};

export function EquipmentChips({ items }: { items: string[] }) {
  if (items.length === 0) return <p className="text-xs text-gray-500">Aucun équipement renseigné</p>;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Équipements">
      {items.map((e) => (
        <li key={e}>
          <Badge>{e}</Badge>
        </li>
      ))}
    </ul>
  );
}

export function RoomCard({
  room,
  actionLabel,
  onAction,
  disabled,
}: {
  room: RoomSearchResult | Pick<RoomDTO, "name" | "type" | "capacity" | "equipment">;
  actionLabel?: string;
  onAction?: () => void;
  disabled?: boolean;
}) {
  const totalMillimes = "totalMillimes" in room ? room.totalMillimes : undefined;
  const discountMillimes = "discountMillimes" in room ? room.discountMillimes ?? 0 : 0;
  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-brand-900">{room.name}</h3>
        <Badge tone="brand">{ROOM_TYPE_LABELS[room.type]}</Badge>
      </div>
      <p className="mt-1 text-sm text-gray-600">
        Capacité : {room.capacity} {room.capacity > 1 ? "personnes" : "personne"}
      </p>
      <div className="mt-3">
        <EquipmentChips items={room.equipment} />
      </div>
      {totalMillimes !== undefined && (
        <div className="mt-4">
          <p className="text-sm font-medium text-brand-900">
            Prix : <span className="text-base">{formatTND(totalMillimes)}</span>
          </p>
          {discountMillimes > 0 && (
            <p className="mt-1 text-xs font-medium text-green-700">
              Remise abonnement : -{formatTND(discountMillimes)}
            </p>
          )}
        </div>
      )}
      {actionLabel && onAction && (
        <div className="mt-4 pt-2">
          <Button onClick={onAction} disabled={disabled} className="w-full">
            {actionLabel}
          </Button>
        </div>
      )}
    </Card>
  );
}
