-- HOOR-2027 MySQL Schema
-- Tables are created automatically on server startup when DB_HOST, DB_NAME,
-- DB_USERNAME, and DB_PASSWORD are configured in .env.
-- This file is provided as a reference for shared hosting / phpMyAdmin import.

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  mobile VARCHAR(30) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  refer_code VARCHAR(24) NOT NULL UNIQUE,
  referred_by_id INT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'user',
  is_banned TINYINT(1) NOT NULL DEFAULT 0,
  is_chat_blocked TINYINT(1) NOT NULL DEFAULT 0,
  deposit_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  wallet_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  avatar_seed VARCHAR(64) NOT NULL,
  withdraw_method_id INT NULL,
  withdraw_method_name VARCHAR(100) NULL,
  withdraw_account_number VARCHAR(80) NULL,
  withdraw_account_title VARCHAR(120) NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  INDEX idx_users_referred_by (referred_by_id),
  INDEX idx_users_mobile (mobile)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash VARCHAR(64) PRIMARY KEY,
  user_id INT NOT NULL,
  admin_actor_id INT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX idx_sessions_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS plans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  image_url VARCHAR(500) NULL,
  price DECIMAL(14,2) NOT NULL,
  daily_earning DECIMAL(14,2) NOT NULL,
  duration_days INT NOT NULL,
  total_return DECIMAL(14,2) NOT NULL,
  first_earning_type VARCHAR(20) NOT NULL DEFAULT 'after_24h',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_plans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  plan_id INT NOT NULL,
  plan_name VARCHAR(120) NOT NULL,
  plan_image_url VARCHAR(500) NULL,
  price DECIMAL(14,2) NOT NULL,
  daily_earning DECIMAL(14,2) NOT NULL,
  duration_days INT NOT NULL,
  total_return DECIMAL(14,2) NOT NULL,
  first_earning_type VARCHAR(20) NOT NULL,
  days_paid INT NOT NULL DEFAULT 0,
  total_earned DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  activation_source VARCHAR(30) NOT NULL DEFAULT 'user',
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  started_at DATETIME NOT NULL,
  next_earning_at DATETIME NULL,
  completed_at DATETIME NULL,
  INDEX idx_user_plans_user (user_id),
  INDEX idx_user_plans_status (status, next_earning_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_methods (
  id INT AUTO_INCREMENT PRIMARY KEY,
  type VARCHAR(20) NOT NULL,
  name VARCHAR(100) NOT NULL,
  account_number VARCHAR(80) NULL,
  account_holder_name VARCHAR(120) NULL,
  logo_url VARCHAR(500) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL,
  INDEX idx_methods_type (type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS deposits (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  method_id INT NULL,
  method_name VARCHAR(100) NOT NULL,
  screenshot_url VARCHAR(500) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  admin_note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL,
  reviewed_at DATETIME NULL,
  INDEX idx_deposits_user (user_id),
  INDEX idx_deposits_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS withdrawals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  requested_amount DECIMAL(14,2) NOT NULL,
  tax_percent DECIMAL(6,2) NOT NULL,
  tax_amount DECIMAL(14,2) NOT NULL,
  net_amount DECIMAL(14,2) NOT NULL,
  method_id INT NULL,
  method_name VARCHAR(100) NOT NULL,
  account_number VARCHAR(80) NOT NULL,
  account_title VARCHAR(120) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  admin_note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL,
  reviewed_at DATETIME NULL,
  INDEX idx_withdrawals_user (user_id),
  INDEX idx_withdrawals_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  type VARCHAR(40) NOT NULL,
  direction VARCHAR(10) NOT NULL,
  balance_type VARCHAR(20) NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  meta_json TEXT NULL,
  description VARCHAR(255) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'completed',
  created_at DATETIME NOT NULL,
  INDEX idx_transactions_user (user_id),
  INDEX idx_transactions_type (type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS referral_commissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  deposit_id INT NOT NULL,
  upline_id INT NOT NULL,
  downline_id INT NOT NULL,
  level INT NOT NULL,
  deposit_amount DECIMAL(14,2) NOT NULL,
  percent DECIMAL(6,2) NOT NULL,
  commission_amount DECIMAL(14,2) NOT NULL,
  created_at DATETIME NOT NULL,
  UNIQUE KEY uq_ref_deposit_level (deposit_id, level),
  INDEX idx_ref_upline (upline_id),
  INDEX idx_ref_downline (downline_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promo_codes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(60) NOT NULL UNIQUE,
  reward_amount DECIMAL(14,2) NOT NULL,
  expires_at DATETIME NULL,
  max_uses INT NOT NULL DEFAULT 100,
  used_count INT NOT NULL DEFAULT 0,
  one_time_per_user TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promo_redemptions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  promo_code_id INT NOT NULL,
  user_id INT NOT NULL,
  reward_amount DECIMAL(14,2) NOT NULL,
  redeemed_at DATETIME NOT NULL,
  INDEX idx_promo_user (promo_code_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  setting_value TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS whatsapp_rewards (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  screenshot_url VARCHAR(500) NOT NULL,
  reward_amount DECIMAL(14,2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  admin_note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL,
  reviewed_at DATETIME NULL,
  INDEX idx_wa_rewards_user (user_id),
  INDEX idx_wa_rewards_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  conversation_user_id INT NOT NULL,
  sender_id INT NOT NULL,
  sender_role VARCHAR(20) NOT NULL,
  message TEXT NOT NULL,
  image_url VARCHAR(500) NULL,
  reactions_json TEXT NULL,
  reply_to_id INT NULL,
  reply_status_id INT NULL,
  is_read_by_admin TINYINT(1) NOT NULL DEFAULT 0,
  is_read_by_user TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL,
  INDEX idx_chat_conv (conversation_user_id, id),
  INDEX idx_chat_unread_admin (is_read_by_admin, sender_role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_statuses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  admin_id INT NOT NULL,
  media_type VARCHAR(20) NOT NULL DEFAULT 'image',
  image_url VARCHAR(500) NULL,
  caption TEXT NULL,
  bg_color VARCHAR(60) NULL,
  created_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX idx_status_exp (expires_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_status_views (
  id INT AUTO_INCREMENT PRIMARY KEY,
  status_id INT NOT NULL,
  user_id INT NOT NULL,
  viewed_at DATETIME NOT NULL,
  UNIQUE KEY uq_status_view (status_id, user_id),
  INDEX idx_status_view_sid (status_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_status_likes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  status_id INT NOT NULL,
  user_id INT NOT NULL,
  liked_at DATETIME NOT NULL,
  UNIQUE KEY uq_status_like (status_id, user_id),
  INDEX idx_status_like_sid (status_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lucky_draw_config (
  id INT PRIMARY KEY,
  title VARCHAR(160) NOT NULL DEFAULT 'Grand 3D Lucky Draw',
  ticket_price DECIMAL(14,2) NOT NULL DEFAULT 100.00,
  draw_ends_at DATETIME NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  winner_1_name VARCHAR(120) NULL,
  winner_1_ticket VARCHAR(40) NULL,
  winner_1_prize VARCHAR(120) NULL,
  winner_2_name VARCHAR(120) NULL,
  winner_2_ticket VARCHAR(40) NULL,
  winner_2_prize VARCHAR(120) NULL,
  winner_3_name VARCHAR(120) NULL,
  winner_3_ticket VARCHAR(40) NULL,
  winner_3_prize VARCHAR(120) NULL,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lucky_draw_tickets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ticket_code VARCHAR(40) NOT NULL UNIQUE,
  user_id INT NOT NULL,
  price DECIMAL(14,2) NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX idx_lucky_tickets_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

