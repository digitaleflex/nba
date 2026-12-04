-- Rattrapage du schéma (décembre 2026)
--
-- Une partie du schéma (sécurité des sessions et appareils, tentatives de connexion,
-- codes de secours 2FA, limites des plans…) avait été appliquée en production hors
-- migrations. Une base neuve construite par `prisma migrate deploy` ne correspondait
-- donc pas à `schema.prisma`.
--
-- Cette migration ajoute uniquement ce qui manque et ne supprime rien :
--   * chaque instruction est idempotente (IF NOT EXISTS, blocs DO tolérant les doublons),
--     donc sans effet sur la production où ces objets existent déjà ;
--   * aucune suppression : la colonne users.ba_role, les index de performance ajoutés
--     à la main et les valeurs par défaut existantes sont conservés ;
--   * les clés étrangères existantes ne sont pas recréées : seul leur ON UPDATE diffère
--     du schéma, sans effet puisque les identifiants ne changent jamais ;
--   * les dates des redpills restent en timestamptz (le schéma dit timestamp(3)) :
--     Prisma lit les deux, et une conversion réécrirait les données en production.
--
-- Vérifié sur une base vide (schéma identique à schema.prisma hors écarts ci-dessus)
-- et sur une copie simulée de la production (aucune modification).

DO $$ BEGIN CREATE TYPE "SecurityEventType" AS ENUM ('LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGIN_NEW_DEVICE', 'LOGIN_NEW_LOCATION', 'LOGIN_SUSPICIOUS_IP', 'LOGIN_SESSION_LIMIT', 'LOGIN_BLOCKED', 'LOGOUT', 'SESSION_CREATED', 'SESSION_REVOKED', 'SESSION_EXPIRED', 'SESSION_HIJACK_DETECTED', 'DEVICE_REGISTERED', 'DEVICE_VERIFIED', 'DEVICE_TRUSTED', 'DEVICE_REVOKED', 'DEVICE_BLOCKED', 'DEVICE_SUSPICIOUS', 'TWOFA_ENABLED', 'TWOFA_DISABLED', 'TWOFA_FAILED', 'TWOFA_BYPASSED', 'TWOFA_RECOVERY_USED', 'PASSWORD_CHANGED', 'PASSWORD_RESET', 'PASSWORD_RESET_FAILED', 'EMAIL_VERIFIED', 'EMAIL_CHANGED', 'ACCOUNT_SUSPENDED', 'ACCOUNT_REACTIVATED', 'ACCOUNT_DELETED', 'ACCOUNT_LOCKED', 'RISK_SCORE_CHANGED', 'IMPOSSIBLE_TRAVEL_DETECTED', 'RATE_LIMIT_EXCEEDED', 'API_KEY_CREATED', 'API_KEY_REVOKED', 'ADMIN_ACTION', 'ROLE_CHANGED', 'PERMISSION_CHANGED', 'DATA_EXPORT', 'DATA_DELETION_REQUEST', 'DATA_DELETION_COMPLETED', 'KYC_SUBMITTED', 'KYC_APPROVED', 'KYC_REJECTED', 'BROKER_VERIFIED', 'SUBSCRIPTION_CHANGED', 'SECURITY_ALERT'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "SecuritySeverity" AS ENUM ('INFO', 'WARNING', 'HIGH', 'CRITICAL'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "DeviceTrustLevel" AS ENUM ('UNKNOWN', 'PENDING', 'VERIFIED', 'TRUSTED', 'SUSPICIOUS', 'BLOCKED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "first_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "devices" ALTER COLUMN "first_seen_at" DROP DEFAULT;
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "flag_datacenter" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "flag_proxy" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "flag_tor" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "flag_vpn" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "is_2fa_bypassed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "last_country" TEXT;
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "risk_score" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "trust_level" "DeviceTrustLevel" NOT NULL DEFAULT 'UNKNOWN';
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "trusted_until" TIMESTAMP(3);
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "city" TEXT;
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "country" TEXT;
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "device_id" UUID;
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "fingerprint" TEXT;
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "is_high_risk" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION;
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION;
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "risk_level" TEXT NOT NULL DEFAULT 'LOW';
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "risk_reason" TEXT;
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "risk_score" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "subscription_plans" ADD COLUMN IF NOT EXISTS "max_devices" INTEGER NOT NULL DEFAULT 3;
ALTER TABLE "subscription_plans" ADD COLUMN IF NOT EXISTS "max_sessions" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "subscription_plans" ADD COLUMN IF NOT EXISTS "require_2fa" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "signals_access_override" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS "security_policies" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "max_sessions" INTEGER NOT NULL DEFAULT 5,
    "max_devices" INTEGER NOT NULL DEFAULT 3,
    "require_2fa" BOOLEAN NOT NULL DEFAULT false,
    "enforce_email_otp" BOOLEAN NOT NULL DEFAULT false,
    "device_trust_days" INTEGER NOT NULL DEFAULT 30,
    "allowed_countries" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "blocked_countries" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "allowed_ips" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "blocked_ips" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "block_vpn" BOOLEAN NOT NULL DEFAULT true,
    "block_tor" BOOLEAN NOT NULL DEFAULT true,
    "block_proxy" BOOLEAN NOT NULL DEFAULT true,
    "notify_new_device" BOOLEAN NOT NULL DEFAULT true,
    "notify_new_location" BOOLEAN NOT NULL DEFAULT true,
    "notify_suspicious" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "security_policies_pkey" PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS "security_events" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "SecurityEventType" NOT NULL,
    "severity" "SecuritySeverity" NOT NULL,
    "details" JSONB NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "device_id" UUID,
    "session_id" UUID,
    "country" TEXT,
    "city" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "risk_score" INTEGER NOT NULL DEFAULT 0,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "security_events_pkey" PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS "login_attempts" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "email" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "type" "AuthAttemptType" NOT NULL DEFAULT 'LOGIN',
    "reason" TEXT,
    "ip_address" TEXT NOT NULL,
    "user_agent" TEXT,
    "device_id" UUID,
    "country" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_attempts_pkey" PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS "two_factor_backup_codes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "two_factor_backup_codes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "security_policies_user_id_key" ON "security_policies"("user_id");
CREATE INDEX IF NOT EXISTS "security_events_user_id_created_at_idx" ON "security_events"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "security_events_type_created_at_idx" ON "security_events"("type", "created_at");
CREATE INDEX IF NOT EXISTS "security_events_severity_created_at_idx" ON "security_events"("severity", "created_at");
CREATE INDEX IF NOT EXISTS "security_events_user_id_type_idx" ON "security_events"("user_id", "type");
CREATE INDEX IF NOT EXISTS "security_events_created_at_idx" ON "security_events"("created_at");
CREATE INDEX IF NOT EXISTS "login_attempts_user_id_created_at_idx" ON "login_attempts"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "login_attempts_email_created_at_idx" ON "login_attempts"("email", "created_at");
CREATE INDEX IF NOT EXISTS "login_attempts_ip_address_created_at_idx" ON "login_attempts"("ip_address", "created_at");
CREATE INDEX IF NOT EXISTS "login_attempts_type_success_created_at_idx" ON "login_attempts"("type", "success", "created_at");
CREATE INDEX IF NOT EXISTS "login_attempts_created_at_idx" ON "login_attempts"("created_at");
CREATE INDEX IF NOT EXISTS "two_factor_backup_codes_user_id_idx" ON "two_factor_backup_codes"("user_id");
CREATE INDEX IF NOT EXISTS "broker_verifications_submitted_at_idx" ON "broker_verifications"("submitted_at");
CREATE INDEX IF NOT EXISTS "devices_trust_level_idx" ON "devices"("trust_level");
CREATE INDEX IF NOT EXISTS "devices_trusted_idx" ON "devices"("trusted");
CREATE INDEX IF NOT EXISTS "messages_conversation_id_created_at_idx" ON "messages"("conversation_id", "created_at");
CREATE INDEX IF NOT EXISTS "sessions_device_id_idx" ON "sessions"("device_id");
CREATE INDEX IF NOT EXISTS "sessions_risk_level_idx" ON "sessions"("risk_level");
DO $$ BEGIN ALTER TABLE "sessions" ADD CONSTRAINT "sessions_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "security_policies" ADD CONSTRAINT "security_policies_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "security_events" ADD CONSTRAINT "security_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "security_events" ADD CONSTRAINT "security_events_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "login_attempts" ADD CONSTRAINT "login_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "login_attempts" ADD CONSTRAINT "login_attempts_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "two_factor_backup_codes" ADD CONSTRAINT "two_factor_backup_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  IF to_regclass('public.audit_logs_hash_unique') IS NOT NULL AND to_regclass('public.audit_logs_hash_key') IS NULL THEN
    ALTER INDEX "audit_logs_hash_unique" RENAME TO "audit_logs_hash_key";
  END IF;
END $$;
