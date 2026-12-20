-- AddForeignKey
ALTER TABLE "email_events" ADD CONSTRAINT "email_events_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "notification_deliveries"("id") ON DELETE SET NULL ON UPDATE CASCADE;
