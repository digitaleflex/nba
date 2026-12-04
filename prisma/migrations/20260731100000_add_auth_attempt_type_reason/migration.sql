-- [2026-12] Rendue rejouable sur une base vide : « login_attempts » n'est créée par aucune
-- migration antérieure (elle l'est par 20261205000000_rattrapage_schema, avec ces colonnes).
-- Sans effet sur une base où la migration est déjà appliquée.

-- CreateEnum
DO $$ BEGIN CREATE TYPE "AuthAttemptType" AS ENUM ('LOGIN', 'SIGNUP'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AlterTable
ALTER TABLE IF EXISTS "login_attempts"
  ADD COLUMN IF NOT EXISTS "type"   "AuthAttemptType" NOT NULL DEFAULT 'LOGIN',
  ADD COLUMN IF NOT EXISTS "reason" TEXT;

-- CreateIndex
DO $$ BEGIN
  IF to_regclass('public.login_attempts') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS "login_attempts_type_success_created_at_idx" ON "login_attempts"("type", "success", "created_at");
  END IF;
END $$;
