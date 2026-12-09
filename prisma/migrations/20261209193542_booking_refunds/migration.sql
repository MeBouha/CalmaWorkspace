-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Booking" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "roomId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "startAt" DATETIME NOT NULL,
    "endAt" DATETIME NOT NULL,
    "participants" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
    "totalMillimes" INTEGER,
    "paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID',
    "paidAt" DATETIME,
    "paymentMethod" TEXT,
    "paidById" TEXT,
    "subscriptionId" TEXT,
    "subscriptionHoursUsed" INTEGER NOT NULL DEFAULT 0,
    "discountMillimes" INTEGER NOT NULL DEFAULT 0,
    "refundStatus" TEXT NOT NULL DEFAULT 'NONE',
    "refundMillimes" INTEGER NOT NULL DEFAULT 0,
    "refundedAt" DATETIME,
    "refundedById" TEXT,
    CONSTRAINT "Booking_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Booking_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Booking_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Booking_paidById_fkey" FOREIGN KEY ("paidById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Booking_refundedById_fkey" FOREIGN KEY ("refundedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Booking" ("discountMillimes", "endAt", "id", "paidAt", "paidById", "participants", "paymentMethod", "paymentStatus", "roomId", "startAt", "status", "subscriptionHoursUsed", "subscriptionId", "totalMillimes", "userId") SELECT "discountMillimes", "endAt", "id", "paidAt", "paidById", "participants", "paymentMethod", "paymentStatus", "roomId", "startAt", "status", "subscriptionHoursUsed", "subscriptionId", "totalMillimes", "userId" FROM "Booking";
DROP TABLE "Booking";
ALTER TABLE "new_Booking" RENAME TO "Booking";
CREATE INDEX "Booking_roomId_startAt_idx" ON "Booking"("roomId", "startAt");
CREATE INDEX "Booking_userId_startAt_idx" ON "Booking"("userId", "startAt");
CREATE INDEX "Booking_startAt_idx" ON "Booking"("startAt");
CREATE INDEX "Booking_subscriptionId_idx" ON "Booking"("subscriptionId");
CREATE INDEX "Booking_paidById_idx" ON "Booking"("paidById");
CREATE INDEX "Booking_refundedById_idx" ON "Booking"("refundedById");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
