-- An approved payroll run never changes: no update, no delete and no new row below it, whoever asks. Only deleting the
-- whole company removes it; its row is then already gone when these triggers fire.
CREATE FUNCTION payroll_run_lock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" = 'approved' AND EXISTS (SELECT 1 FROM "Company" WHERE "id" = OLD."companyId") THEN
    RAISE EXCEPTION 'PAYROLL_LOCKED: the payroll of % is approved', OLD."month";
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

CREATE TRIGGER "PayrollRun_lock" BEFORE UPDATE OR DELETE ON "PayrollRun"
  FOR EACH ROW EXECUTE FUNCTION payroll_run_lock();

-- FOR SHARE waits for an approval that is being saved, so a row cannot slip in beside it.
CREATE FUNCTION payroll_assert_open(run uuid, company uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  current_status "PayrollRunStatus";
BEGIN
  SELECT "status" INTO current_status FROM "PayrollRun" WHERE "id" = run FOR SHARE;
  IF current_status = 'approved' AND EXISTS (SELECT 1 FROM "Company" WHERE "id" = company) THEN
    RAISE EXCEPTION 'PAYROLL_LOCKED: this payroll is approved';
  END IF;
END $$;

CREATE FUNCTION payroll_child_lock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN PERFORM payroll_assert_open(OLD."runId", OLD."companyId"); END IF;
  IF TG_OP <> 'DELETE' THEN PERFORM payroll_assert_open(NEW."runId", NEW."companyId"); END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

CREATE TRIGGER "Payslip_lock" BEFORE INSERT OR UPDATE OR DELETE ON "Payslip"
  FOR EACH ROW EXECUTE FUNCTION payroll_child_lock();
CREATE TRIGGER "PayrollDayDecision_lock" BEFORE INSERT OR UPDATE OR DELETE ON "PayrollDayDecision"
  FOR EACH ROW EXECUTE FUNCTION payroll_child_lock();
CREATE TRIGGER "PayrollManualFields_lock" BEFORE INSERT OR UPDATE OR DELETE ON "PayrollManualFields"
  FOR EACH ROW EXECUTE FUNCTION payroll_child_lock();
CREATE TRIGGER "PayrollAdjustment_lock" BEFORE INSERT OR UPDATE OR DELETE ON "PayrollAdjustment"
  FOR EACH ROW EXECUTE FUNCTION payroll_child_lock();

CREATE FUNCTION payslip_line_lock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    PERFORM payroll_assert_open((SELECT "runId" FROM "Payslip" WHERE "id" = OLD."payslipId"), OLD."companyId");
  END IF;
  IF TG_OP <> 'DELETE' THEN
    PERFORM payroll_assert_open((SELECT "runId" FROM "Payslip" WHERE "id" = NEW."payslipId"), NEW."companyId");
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

CREATE TRIGGER "PayslipLine_lock" BEFORE INSERT OR UPDATE OR DELETE ON "PayslipLine"
  FOR EACH ROW EXECUTE FUNCTION payslip_line_lock();
