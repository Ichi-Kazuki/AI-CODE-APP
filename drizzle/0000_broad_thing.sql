CREATE TABLE `garments` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`category` text NOT NULL,
	`sleeve_type` text DEFAULT 'none' NOT NULL,
	`primary_color` text NOT NULL,
	`secondary_color` text,
	`pattern` text DEFAULT 'solid' NOT NULL,
	`material` text,
	`thickness` text DEFAULT 'medium' NOT NULL,
	`silhouette` text DEFAULT 'regular' NOT NULL,
	`fit` text DEFAULT 'regular' NOT NULL,
	`season` text DEFAULT '[]' NOT NULL,
	`style_tags` text DEFAULT '[]' NOT NULL,
	`formality` text DEFAULT 'medium' NOT NULL,
	`temperature_min` integer,
	`temperature_max` integer,
	`rain_suitability` integer,
	`group_code` text,
	`image_url` text,
	`available` integer DEFAULT true NOT NULL,
	`notes` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `garments_type_available_idx` ON `garments` (`type`,`available`);--> statement-breakpoint
CREATE INDEX `garments_category_idx` ON `garments` (`category`);--> statement-breakpoint
CREATE TABLE `outfit_history` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`top_id` text NOT NULL,
	`bottom_id` text NOT NULL,
	`context` text DEFAULT 'auto' NOT NULL,
	`weather_snapshot` text,
	`temperature_high` integer,
	`temperature_low` integer,
	`humidity` integer,
	`recommendation_rank` integer,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`top_id`) REFERENCES `garments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`bottom_id`) REFERENCES `garments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `outfit_history_date_unique` ON `outfit_history` (`date`);--> statement-breakpoint
CREATE INDEX `outfit_history_date_idx` ON `outfit_history` (`date`);--> statement-breakpoint
CREATE INDEX `outfit_history_top_idx` ON `outfit_history` (`top_id`);