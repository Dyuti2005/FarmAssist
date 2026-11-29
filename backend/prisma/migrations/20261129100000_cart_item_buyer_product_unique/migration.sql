BEGIN;

LOCK TABLE "CartItem" IN SHARE ROW EXCLUSIVE MODE;

WITH duplicate_groups AS (
    SELECT
        "buyerId",
        "productId",
        MIN("id") AS "keeperId",
        SUM("quantity") AS "quantity",
        SUM("subtotal") AS "subtotal"
    FROM "CartItem"
    GROUP BY "buyerId", "productId"
    HAVING COUNT(*) > 1
)
UPDATE "CartItem" AS item
SET
    "quantity" = duplicates."quantity",
    "subtotal" = duplicates."subtotal",
    "priceAtAdd" = CASE
        WHEN duplicates."quantity" <> 0 THEN duplicates."subtotal" / duplicates."quantity"
        ELSE item."priceAtAdd"
    END
FROM duplicate_groups AS duplicates
WHERE item."id" = duplicates."keeperId";

WITH duplicate_rows AS (
    SELECT
        "id",
        ROW_NUMBER() OVER (
            PARTITION BY "buyerId", "productId"
            ORDER BY "id"
        ) AS row_number
    FROM "CartItem"
)
DELETE FROM "CartItem"
WHERE "id" IN (SELECT "id" FROM duplicate_rows WHERE row_number > 1);

CREATE UNIQUE INDEX "CartItem_buyerId_productId_key"
ON "CartItem"("buyerId", "productId");

COMMIT;
