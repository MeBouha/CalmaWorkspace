-- CreateTable
CREATE TABLE "RoomRate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "hourlyMillimes" INTEGER NOT NULL DEFAULT 0,
    "dailyMillimes" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "RoomRate_type_key" ON "RoomRate"("type");
