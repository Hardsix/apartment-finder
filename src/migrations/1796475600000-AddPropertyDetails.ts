import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPropertyDetails1796475600000 implements MigrationInterface {
  name = "AddPropertyDetails1796475600000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "apartment"
        ADD "propertyType" character varying,
        ADD "bathroomCount" integer,
        ADD "landSquareMeters" double precision,
        ADD "searchProfile" character varying`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "apartment"
        DROP COLUMN "propertyType",
        DROP COLUMN "bathroomCount",
        DROP COLUMN "landSquareMeters",
        DROP COLUMN "searchProfile"`
    );
  }
}
