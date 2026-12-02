CREATE TABLE profiles (
  id TEXT PRIMARY KEY NOT NULL,
  slot INTEGER UNIQUE NOT NULL CHECK (slot IN (1, 2)),
  name TEXT NOT NULL,
  reminders INTEGER NOT NULL DEFAULT 0,
  reminder_start INTEGER NOT NULL DEFAULT 9,
  reminder_end INTEGER NOT NULL DEFAULT 21,
  timezone TEXT NOT NULL DEFAULT 'Asia/Yekaterinburg'
);
--> statement-breakpoint
CREATE TABLE days (
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  PRIMARY KEY (profile_id, date)
);
--> statement-breakpoint
CREATE TABLE push_subscriptions (
  endpoint TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  subscription TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX subscriptions_profile_idx ON push_subscriptions (profile_id);
--> statement-breakpoint
CREATE TABLE push_deliveries (
  endpoint TEXT NOT NULL REFERENCES push_subscriptions(endpoint) ON DELETE CASCADE,
  slot TEXT NOT NULL,
  state TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (endpoint, slot)
);
