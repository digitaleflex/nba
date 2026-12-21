-- Conversations de groupe : nom du groupe + rôle des participants
ALTER TABLE "conversations" ADD COLUMN "title" TEXT;
ALTER TABLE "conversation_participants" ADD COLUMN "role" TEXT NOT NULL DEFAULT 'MEMBER';
