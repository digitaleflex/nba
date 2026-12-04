-- [2026-12] Rendue rejouable sur une base vide : sur une base neuve, « trades » et « streaks »
-- n'existent pas encore à ce stade (créées par 20260720120000_create_journal_tables, qui inclut
-- déjà ces colonnes). Sans effet sur une base où la migration est déjà appliquée.

-- Ajout des améliorations du Trading Journal
-- strategy / setupType sur Trade, timezone sur User, lastDisciplineDay sur Streak
-- Les enums TradeStrategy / TradeSetup / (StreakType.DISCIPLINE_STREAK existant) sont ajoutés.

-- Enums
DO $$ BEGIN CREATE TYPE "TradeStrategy" AS ENUM ('SCALPING', 'DAY_TRADING', 'SWING', 'POSITION'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "TradeSetup" AS ENUM ('BREAKOUT', 'PULLBACK', 'REVERSAL', 'RANGE', 'TREND', 'OTHER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Trade.strategy / setupType
ALTER TABLE IF EXISTS "trades" ADD COLUMN IF NOT EXISTS "strategy" "TradeStrategy";
ALTER TABLE IF EXISTS "trades" ADD COLUMN IF NOT EXISTS "setupType" "TradeSetup";

-- User.timezone
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'Europe/Paris';

-- Streak.lastDisciplineDay
ALTER TABLE IF EXISTS "streaks" ADD COLUMN IF NOT EXISTS "last_discipline_day" TIMESTAMP(3);
