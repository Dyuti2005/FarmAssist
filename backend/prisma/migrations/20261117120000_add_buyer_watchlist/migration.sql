CREATE TABLE "WatchlistItem" (
    "id" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WatchlistItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WatchlistItem_buyerId_productId_key" ON "WatchlistItem"("buyerId", "productId");
CREATE INDEX "WatchlistItem_buyerId_createdAt_idx" ON "WatchlistItem"("buyerId", "createdAt");

ALTER TABLE "WatchlistItem" ADD CONSTRAINT "WatchlistItem_buyerId_fkey"
FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WatchlistItem" ADD CONSTRAINT "WatchlistItem_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;