CREATE TABLE `club_holds` (
	`product_id` text PRIMARY KEY NOT NULL,
	`member_id` text NOT NULL,
	`hold_id` text NOT NULL,
	`reserved_at` integer NOT NULL,
	`reserved_until` integer NOT NULL,
	`paid_at` integer,
	`order_id` text,
	CONSTRAINT "club_hold_duration" CHECK("club_holds"."reserved_until" = "club_holds"."reserved_at" + 3600000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_club_hold_id` ON `club_holds` (`hold_id`);--> statement-breakpoint
CREATE INDEX `idx_club_member` ON `club_holds` (`member_id`);