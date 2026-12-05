import * as _ from "lodash";
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity()
@Index("idx_apartment_refresh", ["delistedAt", "lastCheckedAt"])
export class Apartment {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ nullable: false })
  name: string;

  @Index("idx_apartment_url", { unique: true })
  @Column({ nullable: false })
  url: string;

  @Column({ nullable: false, type: "float" })
  squareMeters: number;

  @Column({ nullable: false })
  priceEuros: number;

  @Column({ nullable: true })
  bedroomCount?: number;

  @Column({ nullable: true })
  hasParking?: boolean;

  @Column({ nullable: true })
  hasGarage?: boolean;

  @Column({ nullable: true })
  description?: string;

  @Column({ nullable: true })
  city?: string;

  @Column({ nullable: true })
  neighbourhood?: string;

  @Column({ nullable: true })
  locationInNeighbourhood?: string;

  @Index("idx_apartment_advertisementCode", { unique: true })
  @Column()
  advertisementCode: string;

  @Column({ nullable: true })
  floor?: number;

  @Column({ nullable: true })
  yearBuilt?: number;

  @Column({ nullable: true })
  yearRenovated?: number;

  @Column("json", { nullable: true })
  meta: any;

  /** "flat" | "house" | "weekend_house". */
  @Column({ nullable: true })
  propertyType?: string;

  @Column({ nullable: true })
  bathroomCount?: number;

  /** Plot / garden size, for houses. */
  @Column({ type: "float", nullable: true })
  landSquareMeters?: number;

  /** Which saved search found the listing. */
  @Column({ nullable: true })
  searchProfile?: string;

  /** Which site the listing is from: "njuskalo" | "index". */
  @Column({ nullable: true })
  source?: string;

  /** Publication date as shown by the site, when we were able to read it. */
  @Column({ type: "timestamp", nullable: true })
  publishedAt?: Date;

  /** Latest "published/renewed" date the site showed after publishedAt. */
  @Column({ type: "timestamp", nullable: true })
  siteUpdatedAt?: Date;

  /** When we first saw the listing. */
  @Column({ type: "timestamp", nullable: true })
  firstSeenAt?: Date;

  /** Last time we successfully read the listing from the site. */
  @Column({ type: "timestamp", nullable: true })
  lastSeenAt?: Date;

  /** Last time we tried to read it, whether or not that worked. */
  @Column({ type: "timestamp", nullable: true })
  lastCheckedAt?: Date;

  /** Last time any tracked field changed (updatedAt also moves on checks). */
  @Column({ type: "timestamp", nullable: true })
  lastChangedAt?: Date;

  /** Set when the site reported the listing as gone. */
  @Column({ type: "timestamp", nullable: true })
  delistedAt?: Date;

  /** Consecutive refresh attempts that failed to read the listing. */
  @Column({ default: 0 })
  checkFailures?: number;

  @Index("idx_apartment_created")
  @CreateDateColumn()
  createdAt: Date;

  @Index("idx_apartment_updated")
  @UpdateDateColumn()
  updatedAt: Date;
}
