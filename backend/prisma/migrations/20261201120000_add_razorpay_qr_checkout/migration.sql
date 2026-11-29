BEGIN;

ALTER TABLE "Order"
ADD COLUMN "checkoutKey" TEXT;

CREATE UNIQUE INDEX "Order_checkoutKey_key"
ON "Order"("checkoutKey");

ALTER TABLE "Payment"
ADD COLUMN "intentKey" TEXT,
ADD COLUMN "razorpayQrCodeId" TEXT,
ADD COLUMN "razorpayQrImageUrl" TEXT,
ADD COLUMN "razorpayQrExpiresAt" TIMESTAMP(3),
ADD COLUMN "razorpayQrStatus" TEXT,
ADD COLUMN "activePaymentMethod" TEXT;

CREATE UNIQUE INDEX "Payment_intentKey_key"
ON "Payment"("intentKey");

CREATE UNIQUE INDEX "Payment_razorpayQrCodeId_key"
ON "Payment"("razorpayQrCodeId");

COMMIT;
