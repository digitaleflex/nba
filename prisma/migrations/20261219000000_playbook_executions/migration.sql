
-- CreateTable
CREATE TABLE "playbook_executions" (
    "id" UUID NOT NULL,
    "playbook_id" TEXT NOT NULL,
    "playbook_name" TEXT NOT NULL,
    "severity" TEXT,
    "user_id" UUID,
    "triggered_by" UUID,
    "status" TEXT NOT NULL,
    "steps" JSONB NOT NULL,
    "duration_ms" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "playbook_executions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "playbook_executions_playbook_id_created_at_idx" ON "playbook_executions"("playbook_id", "created_at");

-- CreateIndex
CREATE INDEX "playbook_executions_user_id_created_at_idx" ON "playbook_executions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "playbook_executions_created_at_idx" ON "playbook_executions"("created_at");

-- AddForeignKey
ALTER TABLE "playbook_executions" ADD CONSTRAINT "playbook_executions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

