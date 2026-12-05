import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { ApartmentFinderConfigModule } from "./apartment-finder-config/apartment-finder-config.module";
import { HealthModule } from "./health/health.module";
import { HelloModule } from "./hello/hello.module";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ApartmentFinderConfigService } from "./apartment-finder-config";
import { ApartmentModule } from "./apartment/apartment.module";

@Module({
  imports: [
    ApartmentFinderConfigModule,
    HealthModule,
    HelloModule,
    ApartmentModule,
    TypeOrmModule.forRootAsync({
      imports: [ApartmentFinderConfigModule],
      useFactory: (config: ApartmentFinderConfigService) =>
        config.postgresConnectionConfig,
      inject: [ApartmentFinderConfigService],
    }),
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {}
}
