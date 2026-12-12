-- CR-009 (12 Dec 2026): the Import section is removed from Robo ERP, and with
-- it RoboImportLog, the journal each register import wrote. Nothing else reads
-- that table. Slabs, setups, shifts and delays an import once created are
-- ordinary rows in their own tables and are NOT touched.

-- DropTable
DROP TABLE "RoboImportLog";
