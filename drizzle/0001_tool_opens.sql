CREATE TABLE `tool_stats` (
	`tool_id` text PRIMARY KEY NOT NULL,
	`open_count` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL
);
