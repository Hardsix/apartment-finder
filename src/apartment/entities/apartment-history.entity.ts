import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from "typeorm";
import { Apartment } from "./apartment.entity";

export type ApartmentHistoryEvent =
  | "created"
  | "price_changed"
  | "updated"
  | "delisted"
  | "relisted";

export type ApartmentFieldChanges = Record<string, { from: any; to: any }>;

/**
 * Append-only log of what happened to a listing. A row is written only when
 * something changed, never on a plain "still there" check.
 */
@Entity()
@Index("idx_apartment_history_apartment", ["apartmentId", "observedAt"])
@Index("idx_apartment_history_event", ["eventType", "observedAt"])
export class ApartmentHistory {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column("uuid")
  apartmentId: string;

  @ManyToOne(() => Apartment, { onDelete: "CASCADE" })
  @JoinColumn({ name: "apartmentId" })
  apartment?: Apartment;

  @Column()
  eventType: ApartmentHistoryEvent;

  @Column({ type: "timestamp", default: () => "now()" })
  observedAt: Date;

  /** Price after this event. */
  @Column({ nullable: true })
  priceEuros?: number;

  /** Price before this event; set only for price_changed. */
  @Column({ nullable: true })
  previousPriceEuros?: number;

  /** field -> { from, to } for price_changed / updated. */
  @Column("json", { nullable: true })
  changes?: ApartmentFieldChanges;

  /** The listing as it looked after this event. */
  @Column("json", { nullable: true })
  snapshot?: any;
}
