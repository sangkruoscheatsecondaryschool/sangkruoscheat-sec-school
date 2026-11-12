-- ==============================================================================
-- 20261112000002_add_class_monitor_enum.sql
-- Add 'class_monitor' to public.user_role enum so Class Monitor accounts
-- are stored with their true role in public.profiles instead of 'teacher'.
-- Safe & idempotent: can be run multiple times in Supabase SQL Editor.
-- ==============================================================================

ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'class_monitor';
