import type { Metadata } from "next";
import "./globals.css";
import { NavBar } from "@/components/NavBar";
import { getCurrentUser } from "@/lib/auth-page";
import { countUnreadNotifications, syncBookingReminders } from "@/lib/notifications";

export const metadata: Metadata = {
  title: "Calma WorkSpace",
  description: "Espace de coworking et de révision : salles individuelles, de groupe, de réunion et de formation.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  let unreadCount = 0;
  if (user?.role === "CLIENT") {
    // B-03: make sure due reminders exist before showing the unread badge.
    await syncBookingReminders(user.id);
    unreadCount = await countUnreadNotifications(user.id);
  }
  return (
    <html lang="fr">
      <body className="min-h-screen antialiased">
        <NavBar user={user} unreadCount={unreadCount} />
        <main className="mx-auto max-w-6xl px-4 py-8 print:max-w-none print:p-0">{children}</main>
      </body>
    </html>
  );
}
