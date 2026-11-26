-- Sync the historical migrations with the current Prisma schema.

-- CropPassport fields
ALTER TABLE "CropPassport"
ADD COLUMN "blockchainNetwork" TEXT,
ADD COLUMN "contractAddress" TEXT,
ADD COLUMN "dataHash" TEXT;

-- Order: remove the obsolete migration-only quantity field
ALTER TABLE "Order"
DROP COLUMN "quantity";

ALTER TABLE "Order"
ALTER COLUMN "productId" DROP NOT NULL,
ALTER COLUMN "totalAmount" SET DEFAULT 0.0;

ALTER TABLE "Order"
ADD COLUMN "blockchainDataHash" TEXT,
ADD COLUMN "blockchainNetwork" TEXT,
ADD COLUMN "blockchainStatus" TEXT,
ADD COLUMN "blockchainTransactionHash" TEXT,
ADD COLUMN "blockchainVerifiedAt" TIMESTAMP(3);

-- Correct the Order.product relation
ALTER TABLE "Order"
DROP CONSTRAINT "Order_productId_fkey";

ALTER TABLE "Order"
ADD CONSTRAINT "Order_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "Order_blockchainTransactionHash_key"
ON "Order"("blockchainTransactionHash");

-- DigitalTwinProfile
CREATE TABLE "DigitalTwinProfile" (
    "id" TEXT NOT NULL,
    "cropId" TEXT NOT NULL,
    "season" TEXT,
    "farmStatus" TEXT,
    "twinStatus" TEXT DEFAULT 'Active',
    "healthScore" INTEGER,
    "healthStatus" TEXT,
    "soilPh" DOUBLE PRECISION,
    "soilOrganicMatter" DOUBLE PRECISION,
    "soilN" INTEGER,
    "soilP" INTEGER,
    "soilK" INTEGER,
    "lastSoilTestDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DigitalTwinProfile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DigitalTwinProfile_cropId_key"
ON "DigitalTwinProfile"("cropId");

ALTER TABLE "DigitalTwinProfile"
ADD CONSTRAINT "DigitalTwinProfile_cropId_fkey"
FOREIGN KEY ("cropId") REFERENCES "Crop"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- DigitalTwinActivity
CREATE TABLE "DigitalTwinActivity" (
    "id" TEXT NOT NULL,
    "twinId" TEXT NOT NULL,
    "activityType" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'completed',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DigitalTwinActivity_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "DigitalTwinActivity"
ADD CONSTRAINT "DigitalTwinActivity_twinId_fkey"
FOREIGN KEY ("twinId") REFERENCES "DigitalTwinProfile"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- OrderItem
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT,
    "productName" TEXT NOT NULL,
    "variety" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "priceAtOrder" DOUBLE PRECISION NOT NULL,
    "subtotal" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'CONFIRMED',

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "OrderItem"
ADD CONSTRAINT "OrderItem_orderId_fkey"
FOREIGN KEY ("orderId") REFERENCES "Order"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrderItem"
ADD CONSTRAINT "OrderItem_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

-- Conversation
CREATE TABLE "Conversation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'Farm Conversation',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'en',

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Conversation"
ADD CONSTRAINT "Conversation_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- ChatMessage
CREATE TABLE "ChatMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "sender" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "ChatMessage"
ADD CONSTRAINT "ChatMessage_conversationId_fkey"
FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- CartItem
CREATE TABLE "CartItem" (
    "id" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "priceAtAdd" DOUBLE PRECISION NOT NULL,
    "subtotal" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CartItem_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "CartItem"
ADD CONSTRAINT "CartItem_buyerId_fkey"
FOREIGN KEY ("buyerId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CartItem"
ADD CONSTRAINT "CartItem_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- Payment
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "provider" TEXT DEFAULT 'RAZORPAY',
    "transactionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "razorpayOrderId" TEXT,
    "razorpaySignature" TEXT,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Payment_transactionId_key"
ON "Payment"("transactionId");

CREATE UNIQUE INDEX "Payment_razorpayOrderId_key"
ON "Payment"("razorpayOrderId");

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_orderId_fkey"
FOREIGN KEY ("orderId") REFERENCES "Order"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- PaymentWebhookEvent
CREATE TABLE "PaymentWebhookEvent" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PROCESSED',
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "error" TEXT,

    CONSTRAINT "PaymentWebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PaymentWebhookEvent_eventId_key"
ON "PaymentWebhookEvent"("eventId");
