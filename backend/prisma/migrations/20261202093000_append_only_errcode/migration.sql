-- append-only trigger এর error code: restrict_violation (23001) কে Prisma "Foreign key constraint
-- violated" বলে দেখায় এবং আসল বার্তা হারিয়ে যায়। ডিফল্ট raise_exception (P0001) এ বার্তাটা থাকে।
CREATE OR REPLACE FUNCTION forbid_update_delete() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: record a reversing entry instead', TG_TABLE_NAME;
END $$;
