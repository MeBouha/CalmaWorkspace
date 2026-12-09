import { PageHeader } from "@/components/ui";
import { NotificationsList } from "@/components/NotificationsList";
import { requirePageRole } from "@/lib/auth-page";
import { getClientNotifications } from "@/lib/notifications";

export const metadata = { title: "Notifications · Calma WorkSpace" };

// B-03: confirmations and reminders for the client's sessions.
export default async function NotificationsPage() {
  const user = await requirePageRole(["CLIENT"]);
  const { notifications, unreadCount } = await getClientNotifications(user.id);
  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Retrouvez la confirmation de vos réservations et les rappels envoyés avant vos séances."
      />
      <NotificationsList initialNotifications={notifications} initialUnreadCount={unreadCount} />
    </>
  );
}
