CREATE TABLE `app_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`location_name` text NOT NULL,
	`admin1` text,
	`country` text DEFAULT '日本' NOT NULL,
	`latitude` real NOT NULL,
	`longitude` real NOT NULL,
	`timezone` text DEFAULT 'Asia/Tokyo' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
