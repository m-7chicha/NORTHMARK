-- Risk alerts get their own notification type so users can find, filter and (for low severities) mute them.
ALTER TABLE notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check CHECK (type IN ('ai_alert','task','approval','integration','data_processing','strategy','system','accountability','risk'));
