ALTER TABLE "User"
    ALTER COLUMN "phone" DROP NOT NULL,
    ALTER COLUMN "passwordHash" DROP NOT NULL,
    ADD COLUMN "firebaseUid" TEXT;

CREATE UNIQUE INDEX "User_firebaseUid_key" ON "User"("firebaseUid");
