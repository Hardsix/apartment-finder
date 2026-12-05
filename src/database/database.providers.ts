import { createConnection } from "typeorm";
import { ApartmentFinderConfigService } from "~/apartment-finder-config";

export const databaseProviders = [
  {
    provide: "DATABASE_CONNECTION",
    useFactory: async (configService: ApartmentFinderConfigService) => {
      // Migrations are run once, by the TypeOrmModule connection in AppModule.
      // Running them here too makes the two connections race each other.
      const config = {
        ...configService.postgresConnectionConfig,
        name: "legacy",
        migrationsRun: false,
      };
      return await createConnection(config);
    },
    inject: [ApartmentFinderConfigService],
  },
];
