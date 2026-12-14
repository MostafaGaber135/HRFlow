-- Global catalogue of permission keys (packages/shared/src/permissions.ts). Company sign-up grants
-- these to the system roles, so they must exist in every database, not only in seeded ones.
INSERT INTO "Permission" ("key", "groupKey", "sortOrder") VALUES
  ('att.self', 'att', 0),
  ('att.team', 'att', 1),
  ('att.edit', 'att', 2),
  ('lv.req', 'lv', 3),
  ('lv.team', 'lv', 4),
  ('lv.all', 'lv', 5),
  ('lv.pol', 'lv', 6),
  ('pp.view', 'pp', 7),
  ('pp.edit', 'pp', 8),
  ('pp.roles', 'pp', 9),
  ('rp.view', 'rp', 10),
  ('rp.export', 'rp', 11),
  ('co.set', 'co', 12)
ON CONFLICT ("key") DO NOTHING;
