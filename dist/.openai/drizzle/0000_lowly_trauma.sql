CREATE TABLE `entries` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`request_id` text NOT NULL,
	`title` text NOT NULL,
	`baker` text NOT NULL,
	`challenge` text NOT NULL,
	`design` text NOT NULL,
	`image_key` text NOT NULL,
	`remix` integer DEFAULT 1 NOT NULL,
	`vote_count` integer DEFAULT 0 NOT NULL,
	`score_sum` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_entries_owner_request` ON `entries` (`owner`,`request_id`);--> statement-breakpoint
CREATE INDEX `idx_entries_created` ON `entries` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_entries_challenge_created` ON `entries` (`challenge`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_entries_owner_created` ON `entries` (`owner`,`created_at`);--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`window` integer NOT NULL,
	`hits` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_sessions_token` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE TABLE `templates` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`design` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_templates_owner_created` ON `templates` (`owner`,`created_at`);--> statement-breakpoint
CREATE TABLE `votes` (
	`entry_id` text NOT NULL,
	`voter` text NOT NULL,
	`rating` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`entry_id`, `voter`),
	FOREIGN KEY (`entry_id`) REFERENCES `entries`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`voter`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "rating_range" CHECK("votes"."rating" between 1 and 5)
);
