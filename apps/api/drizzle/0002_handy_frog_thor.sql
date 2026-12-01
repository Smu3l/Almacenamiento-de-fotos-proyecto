DROP INDEX "folders_user_parent_name_uidx";--> statement-breakpoint
CREATE UNIQUE INDEX "folders_root_name_uidx" ON "folders" USING btree ("user_id","name") WHERE parent_id IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "folders_child_name_uidx" ON "folders" USING btree ("user_id","parent_id","name") WHERE parent_id IS NOT NULL;