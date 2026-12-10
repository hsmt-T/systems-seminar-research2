-- Existing environments: stop writes and import User into auth-service FIRST.
-- auth-service/scripts/import-users.ts preserves IDs, hashes and creation dates.
-- This migration removes the old copy after the operator has migrated it.
ALTER TABLE "Product" DROP CONSTRAINT "Product_ownerId_fkey";
ALTER TABLE "Order" DROP CONSTRAINT "Order_userId_fkey";
ALTER TABLE "Favorite" DROP CONSTRAINT "Favorite_userId_fkey";

-- ownerId/userId remain external identity references; ownership checks remain in the API.
DROP TABLE "User";
