import { MigrationInterface, QueryRunner } from "typeorm";

export class AddApartmentHistory1796472000000 implements MigrationInterface {
  name = "AddApartmentHistory1796472000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "apartment"
        ADD "source" character varying,
        ADD "publishedAt" TIMESTAMP,
        ADD "siteUpdatedAt" TIMESTAMP,
        ADD "firstSeenAt" TIMESTAMP,
        ADD "lastSeenAt" TIMESTAMP,
        ADD "lastCheckedAt" TIMESTAMP,
        ADD "lastChangedAt" TIMESTAMP,
        ADD "delistedAt" TIMESTAMP,
        ADD "checkFailures" integer NOT NULL DEFAULT 0`
    );
    // Existing rows: the best we know is when we first stored them and when
    // we last overwrote them. lastCheckedAt stays NULL so the refresh job
    // picks them up first.
    await queryRunner.query(
      `UPDATE "apartment" SET
        "firstSeenAt" = "createdAt",
        "lastSeenAt" = "updatedAt",
        "lastChangedAt" = "updatedAt",
        "source" = CASE
          WHEN "url" ILIKE '%njuskalo.hr%' THEN 'njuskalo'
          WHEN "url" ILIKE '%index.hr%' THEN 'index'
        END`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_apartment_refresh" ON "apartment" ("delistedAt", "lastCheckedAt")`
    );

    await queryRunner.query(
      `CREATE TABLE "apartment_history" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "apartmentId" uuid NOT NULL,
        "eventType" character varying NOT NULL,
        "observedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "priceEuros" integer,
        "previousPriceEuros" integer,
        "changes" json,
        "snapshot" json,
        CONSTRAINT "PK_apartment_history" PRIMARY KEY ("id"),
        CONSTRAINT "FK_apartment_history_apartment" FOREIGN KEY ("apartmentId")
          REFERENCES "apartment"("id") ON DELETE CASCADE
      )`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_apartment_history_apartment" ON "apartment_history" ("apartmentId", "observedAt")`
    );
    await queryRunner.query(
      `CREATE INDEX "idx_apartment_history_event" ON "apartment_history" ("eventType", "observedAt")`
    );

    // Baseline entry for everything already stored, so every listing has a
    // starting point. Earlier price changes were never kept and can't be
    // reconstructed.
    await queryRunner.query(
      `INSERT INTO "apartment_history" ("apartmentId", "eventType", "observedAt", "priceEuros", "snapshot")
       SELECT a."id", 'created', a."createdAt", a."priceEuros", (to_jsonb(a) - 'meta')::json
       FROM "apartment" a`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "apartment_history"`);
    await queryRunner.query(`DROP INDEX "idx_apartment_refresh"`);
    await queryRunner.query(
      `ALTER TABLE "apartment"
        DROP COLUMN "source",
        DROP COLUMN "publishedAt",
        DROP COLUMN "siteUpdatedAt",
        DROP COLUMN "firstSeenAt",
        DROP COLUMN "lastSeenAt",
        DROP COLUMN "lastCheckedAt",
        DROP COLUMN "lastChangedAt",
        DROP COLUMN "delistedAt",
        DROP COLUMN "checkFailures"`
    );
  }
}
