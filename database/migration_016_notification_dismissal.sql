-- Inbox dismissal must not delete request responses, missions or private messages.
ALTER TABLE notifications ADD COLUMN dismissed_at TIMESTAMPTZ;
CREATE INDEX notifications_visible_donor ON notifications(donor_id,id DESC) WHERE dismissed_at IS NULL;
