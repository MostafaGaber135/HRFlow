-- Phase 9b: mobile numbers are stored in international E.164 form (+201000000001).
-- Spaces, dashes and brackets go; Egyptian 01xxxxxxxxx gains +20; 00 becomes +. Anything else stays as typed.
WITH cleaned AS (
  SELECT id, regexp_replace(phone, '[ ()-]', '', 'g') AS digits FROM "User" WHERE phone IS NOT NULL
)
UPDATE "User" AS u
SET phone = CASE
  WHEN c.digits ~ '^\+[1-9][0-9]{7,14}$' THEN c.digits
  WHEN c.digits ~ '^01[0-9]{9}$' THEN '+2' || c.digits
  WHEN c.digits ~ '^00[1-9][0-9]{7,14}$' THEN '+' || substr(c.digits, 3)
  ELSE u.phone
END
FROM cleaned AS c
WHERE u.id = c.id;
