"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Alert, Badge, Button, Card } from "./ui";
import { fetchJson } from "@/lib/fetch-json";
import type { NotificationDTO } from "@/lib/notifications";

type Props = { initialNotifications: NotificationDTO[]; initialUnreadCount: number };

export function NotificationsList({ initialNotifications, initialUnreadCount }: Props) {
  const router = useRouter();
  const [notifications, setNotifications] = useState(initialNotifications);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function markRead(id?: string) {
    setBusy(true);
    setError(null);
    const res = await fetchJson<{ updated: number; unreadCount: number }>("/api/notifications", {
      method: "PATCH",
      body: JSON.stringify(id ? { id } : {}),
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const readAt = new Date().toISOString();
    setNotifications((list) =>
      list.map((n) => (!id || n.id === id ? { ...n, readAt: n.readAt ?? readAt } : n)),
    );
    setUnreadCount(res.data.unreadCount);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {error && <Alert>{error}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-700">
          {notifications.length} message{notifications.length === 1 ? "" : "s"} · {unreadCount} non lu
          {unreadCount === 1 ? "" : "s"}
        </p>
        {unreadCount > 0 && (
          <Button variant="secondary" onClick={() => markRead()} disabled={busy}>
            Tout marquer comme lu
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <Alert kind="info">Aucune notification pour le moment.</Alert>
      ) : (
        <ul className="grid gap-3">
          {notifications.map((notification) => {
            const unread = !notification.readAt;
            return (
              <li key={notification.id}>
                <Card className={unread ? "border-brand-200 bg-brand-50/40" : undefined}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={notification.type === "REMINDER" ? "brand" : "green"}>
                          {notification.title}
                        </Badge>
                        {unread && <span className="text-xs font-medium text-brand-700">Non lu</span>}
                      </div>
                      <p className="mt-2 text-sm text-gray-800">{notification.message}</p>
                      <p className="mt-1 text-xs text-gray-500">
                        {format(new Date(notification.createdAt), "d MMMM yyyy 'à' HH:mm", { locale: fr })}
                      </p>
                    </div>
                    {unread && (
                      <Button
                        variant="secondary"
                        onClick={() => markRead(notification.id)}
                        disabled={busy}
                        aria-label={`Marquer comme lu : ${notification.title}`}
                      >
                        Marquer comme lu
                      </Button>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
