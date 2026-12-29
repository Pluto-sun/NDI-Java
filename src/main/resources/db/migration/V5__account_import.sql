CREATE TABLE `account_import_lock` (
  `actor_id` binary(16) NOT NULL,
  PRIMARY KEY (`actor_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `account_import_task` (
  `actor_id` binary(16) NOT NULL,
  `id` binary(16) NOT NULL,
  `bucket_name` varchar(255) NOT NULL,
  `object_key` varchar(1000) NOT NULL,
  `byte_size` bigint NOT NULL,
  `sha256_hex` char(64) NOT NULL,
  `task_json` json NOT NULL,
  `updated_at` timestamp(6) NOT NULL,
  PRIMARY KEY (`actor_id`),
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
