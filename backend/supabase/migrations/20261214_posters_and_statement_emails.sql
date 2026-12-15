-- Applied to mhynzhzeqhylygrbkjyu on 2026-12-14 (Supabase migration store_posters_and_statement_emails).
-- Public bucket for program posters uploaded from the admin's poster editor.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('program-posters', 'program-posters', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Monthly statement emails: when each paid statement was emailed, to whom, and the last send error.
alter table store.payouts add column if not exists notified_at timestamptz;
alter table store.payouts add column if not exists notified_to text;
alter table store.payouts add column if not exists notify_error text;

-- Email service (Resend) settings, set on the admin Settings tab.
alter table store.settings add column if not exists email_api_key text;
alter table store.settings add column if not exists email_from text;
alter table store.settings add column if not exists email_reply_to text;
