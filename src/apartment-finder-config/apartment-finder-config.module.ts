import { Global, Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ApartmentFinderConfigService } from "./apartment-finder-config.service";

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config: Record<string, unknown>) => {
        if (!Number.isInteger(Number(config.PORT))) {
          throw new Error("PORT must be set to a number");
        }
        return config;
      },
    }),
  ],
  providers: [ApartmentFinderConfigService],
  exports: [ApartmentFinderConfigService],
})
export class ApartmentFinderConfigModule {}
