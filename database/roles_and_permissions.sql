-- PostgreSQL least-privilege roles for BloodLink production deployments.
-- Execute as a PostgreSQL administrator after replacing placeholder passwords.
-- Never run the Express runtime with a superuser or migration-owner role.

-- 1. Create roles if they do not exist (replace strong passwords before running)
-- CREATE ROLE bloodlink_migrator WITH LOGIN PASSWORD 'REPLACE_WITH_STRONG_MIGRATOR_PASSWORD' NOSUPERUSER NOCREATEDB NOCREATEROLE;
-- CREATE ROLE bloodlink_app      WITH LOGIN PASSWORD 'REPLACE_WITH_STRONG_APP_PASSWORD'      NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
-- CREATE ROLE bloodlink_backup   WITH LOGIN PASSWORD 'REPLACE_WITH_STRONG_BACKUP_PASSWORD'   NOSUPERUSER NOCREATEDB NOCREATEROLE;

-- 2. Restrict default public schema creation privileges
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- 3. Runtime application role: DML only on application tables, no DDL, no TRUNCATE
GRANT USAGE ON SCHEMA public TO bloodlink_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO bloodlink_app;
REVOKE INSERT, UPDATE, DELETE ON schema_migrations FROM bloodlink_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO bloodlink_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO bloodlink_app;

-- Ensure future tables created by bloodlink_migrator remain accessible to bloodlink_app
ALTER DEFAULT PRIVILEGES FOR ROLE bloodlink_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO bloodlink_app;
ALTER DEFAULT PRIVILEGES FOR ROLE bloodlink_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO bloodlink_app;

-- 4. Backup role: read-only access for pg_dump
GRANT CONNECT ON DATABASE bloodlink TO bloodlink_backup;
GRANT USAGE ON SCHEMA public TO bloodlink_backup;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO bloodlink_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO bloodlink_backup;
ALTER DEFAULT PRIVILEGES FOR ROLE bloodlink_migrator IN SCHEMA public
  GRANT SELECT ON TABLES TO bloodlink_backup;
