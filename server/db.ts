import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';

export type DbDriver = 'mysql' | 'sqlite';

export interface QueryResult {
  insertId: number;
  affectedRows: number;
}

export interface DbClient {
  driver: DbDriver;
  query<T = Record<string, any>>(sql: string, params?: any[]): Promise<T[]>;
  queryOne<T = Record<string, any>>(sql: string, params?: any[]): Promise<T | null>;
  execute(sql: string, params?: any[]): Promise<QueryResult>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
}

const DEFAULT_SETTINGS: Record<string, string> = {
  site_name: 'HOOR-2027',
  site_logo_url: '/assets/aistudio/unnamed_ee986d89.jpg',
  imgbb_api_key: '',
  quick_amounts: '500,1000,2000,5000,10000,25000',
  withdrawal_rules:
    '1. Minimum withdrawal amount is Rs 300.\n2. At least one active investment plan is required before placing a withdrawal.\n3. Withdrawal requests are reviewed and processed within 1 to 24 hours.\n4. Make sure your bound account number and account title match your wallet account.\n5. Only Wallet Balance can be withdrawn.',
  withdrawal_tax_percent: '10',
  min_withdrawal: '300',
  referral_l1_percent: '10',
  referral_l2_percent: '2',
  referral_l3_percent: '1',
  support_info: '',
  free_reward_amount: '50',
  whatsapp_channel_url: '',
  certificate_1_url: '',
  certificate_2_url: '',
};

const MYSQL_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS users (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash VARCHAR(64) PRIMARY KEY,
    user_id INT NOT NULL,
    admin_actor_id INT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME NOT NULL,
    INDEX idx_sessions_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS plans (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS user_plans (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS payment_methods (
    id INT AUTO_INCREMENT PRIMARY KEY,
    type VARCHAR(20) NOT NULL,
    name VARCHAR(100) NOT NULL,
    account_number VARCHAR(80) NULL,
    account_holder_name VARCHAR(120) NULL,
    logo_url VARCHAR(500) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL,
    INDEX idx_methods_type (type)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS deposits (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS withdrawals (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS transactions (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS referral_commissions (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS promo_codes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(60) NOT NULL UNIQUE,
    reward_amount DECIMAL(14,2) NOT NULL,
    expires_at DATETIME NULL,
    max_uses INT NOT NULL DEFAULT 100,
    used_count INT NOT NULL DEFAULT 0,
    one_time_per_user TINYINT(1) NOT NULL DEFAULT 1,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS promo_redemptions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    promo_code_id INT NOT NULL,
    user_id INT NOT NULL,
    reward_amount DECIMAL(14,2) NOT NULL,
    redeemed_at DATETIME NOT NULL,
    INDEX idx_promo_user (promo_code_id, user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS settings (
    setting_key VARCHAR(80) PRIMARY KEY,
    setting_value TEXT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS whatsapp_rewards (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    screenshot_url VARCHAR(500) NOT NULL,
    reward_amount DECIMAL(14,2) NOT NULL DEFAULT 50.00,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    admin_note VARCHAR(255) NULL,
    created_at DATETIME NOT NULL,
    reviewed_at DATETIME NULL,
    INDEX idx_wa_user (user_id),
    INDEX idx_wa_status (status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS chat_statuses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    admin_id INT NOT NULL,
    media_type VARCHAR(20) NOT NULL DEFAULT 'image',
    image_url VARCHAR(500) NULL,
    caption TEXT NULL,
    bg_color VARCHAR(60) NULL,
    created_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    INDEX idx_status_exp (expires_at, id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS chat_status_views (
    id INT AUTO_INCREMENT PRIMARY KEY,
    status_id INT NOT NULL,
    user_id INT NOT NULL,
    viewed_at DATETIME NOT NULL,
    UNIQUE KEY uq_status_view (status_id, user_id),
    INDEX idx_status_view_sid (status_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS chat_status_likes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    status_id INT NOT NULL,
    user_id INT NOT NULL,
    liked_at DATETIME NOT NULL,
    UNIQUE KEY uq_status_like (status_id, user_id),
    INDEX idx_status_like_sid (status_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS lucky_draw_config (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS lucky_draw_tickets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ticket_code VARCHAR(40) NOT NULL UNIQUE,
    user_id INT NOT NULL,
    price DECIMAL(14,2) NOT NULL,
    created_at DATETIME NOT NULL,
    INDEX idx_lucky_tickets_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const SQLITE_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    mobile TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    refer_code TEXT NOT NULL UNIQUE,
    referred_by_id INTEGER NULL,
    role TEXT NOT NULL DEFAULT 'user',
    is_banned INTEGER NOT NULL DEFAULT 0,
    is_chat_blocked INTEGER NOT NULL DEFAULT 0,
    deposit_balance REAL NOT NULL DEFAULT 0,
    wallet_balance REAL NOT NULL DEFAULT 0,
    avatar_seed TEXT NOT NULL,
    withdraw_method_id INTEGER NULL,
    withdraw_method_name TEXT NULL,
    withdraw_account_number TEXT NULL,
    withdraw_account_title TEXT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_referred_by ON users(referred_by_id)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    admin_actor_id INTEGER NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    image_url TEXT NULL,
    price REAL NOT NULL,
    daily_earning REAL NOT NULL,
    duration_days INTEGER NOT NULL,
    total_return REAL NOT NULL,
    first_earning_type TEXT NOT NULL DEFAULT 'after_24h',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS user_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    plan_id INTEGER NOT NULL,
    plan_name TEXT NOT NULL,
    plan_image_url TEXT NULL,
    price REAL NOT NULL,
    daily_earning REAL NOT NULL,
    duration_days INTEGER NOT NULL,
    total_return REAL NOT NULL,
    first_earning_type TEXT NOT NULL,
    days_paid INTEGER NOT NULL DEFAULT 0,
    total_earned REAL NOT NULL DEFAULT 0,
    activation_source TEXT NOT NULL DEFAULT 'user',
    status TEXT NOT NULL DEFAULT 'active',
    started_at TEXT NOT NULL,
    next_earning_at TEXT NULL,
    completed_at TEXT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_user_plans_user ON user_plans(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_user_plans_status ON user_plans(status, next_earning_at)`,
  `CREATE TABLE IF NOT EXISTS payment_methods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    name TEXT NOT NULL,
    account_number TEXT NULL,
    account_holder_name TEXT NULL,
    logo_url TEXT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS deposits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    method_id INTEGER NULL,
    method_name TEXT NOT NULL,
    screenshot_url TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT NULL,
    created_at TEXT NOT NULL,
    reviewed_at TEXT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS withdrawals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    requested_amount REAL NOT NULL,
    tax_percent REAL NOT NULL,
    tax_amount REAL NOT NULL,
    net_amount REAL NOT NULL,
    method_id INTEGER NULL,
    method_name TEXT NOT NULL,
    account_number TEXT NOT NULL,
    account_title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT NULL,
    created_at TEXT NOT NULL,
    reviewed_at TEXT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    direction TEXT NOT NULL,
    balance_type TEXT NOT NULL,
    amount REAL NOT NULL,
    meta_json TEXT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'completed',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id)`,
  `CREATE TABLE IF NOT EXISTS referral_commissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    deposit_id INTEGER NOT NULL,
    upline_id INTEGER NOT NULL,
    downline_id INTEGER NOT NULL,
    level INTEGER NOT NULL,
    deposit_amount REAL NOT NULL,
    percent REAL NOT NULL,
    commission_amount REAL NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(deposit_id, level)
  )`,
  `CREATE TABLE IF NOT EXISTS promo_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    reward_amount REAL NOT NULL,
    expires_at TEXT NULL,
    max_uses INTEGER NOT NULL DEFAULT 100,
    used_count INTEGER NOT NULL DEFAULT 0,
    one_time_per_user INTEGER NOT NULL DEFAULT 1,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS promo_redemptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    promo_code_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    reward_amount REAL NOT NULL,
    redeemed_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS whatsapp_rewards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    screenshot_url TEXT NOT NULL,
    reward_amount REAL NOT NULL DEFAULT 50,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT NULL,
    created_at TEXT NOT NULL,
    reviewed_at TEXT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_wa_user ON whatsapp_rewards(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_wa_status ON whatsapp_rewards(status)`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_user_id INTEGER NOT NULL,
    sender_id INTEGER NOT NULL,
    sender_role TEXT NOT NULL,
    message TEXT NOT NULL,
    image_url TEXT NULL,
    reactions_json TEXT NULL,
    reply_to_id INTEGER NULL,
    reply_status_id INTEGER NULL,
    is_read_by_admin INTEGER NOT NULL DEFAULT 0,
    is_read_by_user INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_chat_conv ON chat_messages(conversation_user_id, id)`,
  `CREATE INDEX IF NOT EXISTS idx_chat_unread_admin ON chat_messages(is_read_by_admin, sender_role)`,
  `CREATE TABLE IF NOT EXISTS chat_statuses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id INTEGER NOT NULL,
    media_type TEXT NOT NULL DEFAULT 'image',
    image_url TEXT NULL,
    caption TEXT NULL,
    bg_color TEXT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_status_exp ON chat_statuses(expires_at, id)`,
  `CREATE TABLE IF NOT EXISTS chat_status_views (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    status_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    viewed_at TEXT NOT NULL,
    UNIQUE(status_id, user_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_status_view_sid ON chat_status_views(status_id)`,
  `CREATE TABLE IF NOT EXISTS chat_status_likes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    status_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    liked_at TEXT NOT NULL,
    UNIQUE(status_id, user_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_status_like_sid ON chat_status_likes(status_id)`,
];

async function ensureColumn(
  db: DbClient,
  table: string,
  column: string,
  mysqlDef: string,
  sqliteDef: string,
): Promise<void> {
  if (db.driver === 'mysql') {
    const row = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, column],
    );
    if (!row || Number(row.cnt) === 0) {
      await db.execute(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${mysqlDef}`);
    }
  } else {
    const cols = await db.query<{ name: string }>(`PRAGMA table_info(${table})`);
    if (!cols.some((c) => c.name === column)) {
      await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${sqliteDef}`);
    }
  }
}

interface VersionedMigration {
  version: number;
  name: string;
  up: (db: DbClient) => Promise<void>;
}

// Add any future schema additions to this list; they auto-run once on startup on both MySQL (Hostinger) and SQLite.
const VERSIONED_MIGRATIONS: VersionedMigration[] = [
  {
    version: 1,
    name: 'ensure_baseline_columns_and_indexes',
    async up(db) {
      await ensureColumn(db, 'deposits', 'admin_note', 'VARCHAR(255) NULL', 'TEXT NULL');
      await ensureColumn(db, 'withdrawals', 'admin_note', 'VARCHAR(255) NULL', 'TEXT NULL');
      await ensureColumn(db, 'user_plans', 'activation_source', "VARCHAR(30) NOT NULL DEFAULT 'user'", "TEXT NOT NULL DEFAULT 'user'");
      await ensureColumn(db, 'sessions', 'admin_actor_id', 'INT NULL', 'INTEGER NULL');
    },
  },
  {
    version: 2,
    name: 'add_users_is_banned',
    async up(db) {
      await ensureColumn(
        db,
        'users',
        'is_banned',
        'TINYINT(1) NOT NULL DEFAULT 0',
        'INTEGER NOT NULL DEFAULT 0',
      );
    },
  },
  {
    version: 3,
    name: 'add_whatsapp_rewards_table',
    async up(db) {
      if (db.driver === 'mysql') {
        await db.execute(
          `CREATE TABLE IF NOT EXISTS whatsapp_rewards (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            screenshot_url VARCHAR(500) NOT NULL,
            reward_amount DECIMAL(14,2) NOT NULL DEFAULT 50.00,
            status VARCHAR(20) NOT NULL DEFAULT 'pending',
            admin_note VARCHAR(255) NULL,
            created_at DATETIME NOT NULL,
            reviewed_at DATETIME NULL,
            INDEX idx_wa_user (user_id),
            INDEX idx_wa_status (status)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
        );
      } else {
        await db.execute(
          `CREATE TABLE IF NOT EXISTS whatsapp_rewards (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            screenshot_url TEXT NOT NULL,
            reward_amount REAL NOT NULL DEFAULT 50,
            status TEXT NOT NULL DEFAULT 'pending',
            admin_note TEXT NULL,
            created_at TEXT NOT NULL,
            reviewed_at TEXT NULL
          )`,
        );
        await db.execute('CREATE INDEX IF NOT EXISTS idx_wa_user ON whatsapp_rewards(user_id)');
        await db.execute('CREATE INDEX IF NOT EXISTS idx_wa_status ON whatsapp_rewards(status)');
      }
    },
  },
  {
    version: 4,
    name: 'add_chat_messages_and_is_chat_blocked',
    async up(db) {
      await ensureColumn(
        db,
        'users',
        'is_chat_blocked',
        'TINYINT(1) NOT NULL DEFAULT 0',
        'INTEGER NOT NULL DEFAULT 0',
      );
      if (db.driver === 'mysql') {
        await db.execute(
          `CREATE TABLE IF NOT EXISTS chat_messages (
            id INT AUTO_INCREMENT PRIMARY KEY,
            conversation_user_id INT NOT NULL,
            sender_id INT NOT NULL,
            sender_role VARCHAR(20) NOT NULL,
            message TEXT NOT NULL,
            is_read_by_admin TINYINT(1) NOT NULL DEFAULT 0,
            is_read_by_user TINYINT(1) NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL,
            INDEX idx_chat_conv (conversation_user_id, id),
            INDEX idx_chat_unread_admin (is_read_by_admin, sender_role)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
        );
      } else {
        await db.execute(
          `CREATE TABLE IF NOT EXISTS chat_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            conversation_user_id INTEGER NOT NULL,
            sender_id INTEGER NOT NULL,
            sender_role TEXT NOT NULL,
            message TEXT NOT NULL,
            is_read_by_admin INTEGER NOT NULL DEFAULT 0,
            is_read_by_user INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
          )`,
        );
        await db.execute('CREATE INDEX IF NOT EXISTS idx_chat_conv ON chat_messages(conversation_user_id, id)');
        await db.execute('CREATE INDEX IF NOT EXISTS idx_chat_unread_admin ON chat_messages(is_read_by_admin, sender_role)');
      }
    },
  },
  {
    version: 5,
    name: 'add_chat_image_and_reactions',
    async up(db) {
      await ensureColumn(db, 'chat_messages', 'image_url', 'VARCHAR(500) NULL', 'TEXT NULL');
      await ensureColumn(db, 'chat_messages', 'reactions_json', 'TEXT NULL', 'TEXT NULL');
    },
  },
  {
    version: 6,
    name: 'add_chat_statuses_and_replies',
    async up(db) {
      await ensureColumn(db, 'chat_messages', 'reply_to_id', 'INT NULL', 'INTEGER NULL');
      if (db.driver === 'mysql') {
        await db.execute(
          `CREATE TABLE IF NOT EXISTS chat_statuses (
            id INT AUTO_INCREMENT PRIMARY KEY,
            admin_id INT NOT NULL,
            media_type VARCHAR(20) NOT NULL DEFAULT 'image',
            image_url VARCHAR(500) NULL,
            caption TEXT NULL,
            bg_color VARCHAR(60) NULL,
            created_at DATETIME NOT NULL,
            expires_at DATETIME NOT NULL,
            INDEX idx_status_exp (expires_at, id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
        );
        await db.execute(
          `CREATE TABLE IF NOT EXISTS chat_status_views (
            id INT AUTO_INCREMENT PRIMARY KEY,
            status_id INT NOT NULL,
            user_id INT NOT NULL,
            viewed_at DATETIME NOT NULL,
            UNIQUE KEY uq_status_view (status_id, user_id),
            INDEX idx_status_view_sid (status_id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
        );
      } else {
        await db.execute(
          `CREATE TABLE IF NOT EXISTS chat_statuses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            admin_id INTEGER NOT NULL,
            media_type TEXT NOT NULL DEFAULT 'image',
            image_url TEXT NULL,
            caption TEXT NULL,
            bg_color TEXT NULL,
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL
          )`,
        );
        await db.execute('CREATE INDEX IF NOT EXISTS idx_status_exp ON chat_statuses(expires_at, id)');
        await db.execute(
          `CREATE TABLE IF NOT EXISTS chat_status_views (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            status_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            viewed_at TEXT NOT NULL,
            UNIQUE(status_id, user_id)
          )`,
        );
        await db.execute('CREATE INDEX IF NOT EXISTS idx_status_view_sid ON chat_status_views(status_id)');
      }
    },
  },
  {
    version: 7,
    name: 'add_chat_status_likes_and_status_reply',
    async up(db) {
      await ensureColumn(db, 'chat_messages', 'reply_status_id', 'INT NULL', 'INTEGER NULL');
      if (db.driver === 'mysql') {
        await db.execute(
          `CREATE TABLE IF NOT EXISTS chat_status_likes (
            id INT AUTO_INCREMENT PRIMARY KEY,
            status_id INT NOT NULL,
            user_id INT NOT NULL,
            liked_at DATETIME NOT NULL,
            UNIQUE KEY uq_status_like (status_id, user_id),
            INDEX idx_status_like_sid (status_id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
        );
      } else {
        await db.execute(
          `CREATE TABLE IF NOT EXISTS chat_status_likes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            status_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            liked_at TEXT NOT NULL,
            UNIQUE(status_id, user_id)
          )`,
        );
        await db.execute('CREATE INDEX IF NOT EXISTS idx_status_like_sid ON chat_status_likes(status_id)');
      }
    },
  },
  {
    version: 8,
    name: 'add_lucky_draw_tables',
    async up(db) {
      if (db.driver === 'mysql') {
        await db.execute(
          `CREATE TABLE IF NOT EXISTS lucky_draw_config (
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
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
        );
        await db.execute(
          `CREATE TABLE IF NOT EXISTS lucky_draw_tickets (
            id INT AUTO_INCREMENT PRIMARY KEY,
            ticket_code VARCHAR(40) NOT NULL UNIQUE,
            user_id INT NOT NULL,
            price DECIMAL(14,2) NOT NULL,
            created_at DATETIME NOT NULL,
            INDEX idx_lucky_tickets_user (user_id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
        );
      } else {
        await db.execute(
          `CREATE TABLE IF NOT EXISTS lucky_draw_config (
            id INTEGER PRIMARY KEY,
            title TEXT NOT NULL DEFAULT 'Grand 3D Lucky Draw',
            ticket_price REAL NOT NULL DEFAULT 100,
            draw_ends_at TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'active',
            winner_1_name TEXT NULL,
            winner_1_ticket TEXT NULL,
            winner_1_prize TEXT NULL,
            winner_2_name TEXT NULL,
            winner_2_ticket TEXT NULL,
            winner_2_prize TEXT NULL,
            winner_3_name TEXT NULL,
            winner_3_ticket TEXT NULL,
            winner_3_prize TEXT NULL,
            updated_at TEXT NOT NULL
          )`,
        );
        await db.execute(
          `CREATE TABLE IF NOT EXISTS lucky_draw_tickets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticket_code TEXT NOT NULL UNIQUE,
            user_id INTEGER NOT NULL,
            price REAL NOT NULL,
            created_at TEXT NOT NULL
          )`,
        );
        await db.execute('CREATE INDEX IF NOT EXISTS idx_lucky_tickets_user ON lucky_draw_tickets(user_id)');
      }
    },
  },
];

async function runVersionedMigrations(db: DbClient): Promise<void> {
  if (db.driver === 'mysql') {
    await db.execute(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version INT PRIMARY KEY,
        name VARCHAR(160) NOT NULL,
        applied_at DATETIME NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    );
  } else {
    await db.execute(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      )`,
    );
  }

  const appliedRows = await db.query<{ version: number }>('SELECT version FROM schema_migrations');
  const applied = new Set(appliedRows.map((r) => Number(r.version)));

  for (const mig of VERSIONED_MIGRATIONS) {
    if (applied.has(mig.version)) continue;
    await mig.up(db);
    await db.execute(
      'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
      [mig.version, mig.name, toSqlDate()],
    );
    console.log(`[HOOR-2027] Auto-applied migration #${mig.version}: ${mig.name}`);
  }
}

let activeDb: DbClient | null = null;
let mysqlPool: Pool | null = null;
let sqliteDb: DatabaseSyncType | null = null;

function wrapMysqlConnection(conn: mysql.Pool | mysql.PoolConnection): DbClient {
  const client: DbClient = {
    driver: 'mysql',
    async query<T = Record<string, any>>(sql: string, params: any[] = []): Promise<T[]> {
      const [rows] = await conn.execute<RowDataPacket[]>(sql, params);
      return rows as T[];
    },
    async queryOne<T = Record<string, any>>(sql: string, params: any[] = []): Promise<T | null> {
      const rows = await client.query<T>(sql, params);
      return rows.length > 0 ? rows[0] : null;
    },
    async execute(sql: string, params: any[] = []): Promise<QueryResult> {
      const [result] = await conn.execute<ResultSetHeader>(sql, params);
      return {
        insertId: Number(result.insertId || 0),
        affectedRows: Number(result.affectedRows || 0),
      };
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      if ('getConnection' in conn) {
        const txConn = await (conn as mysql.Pool).getConnection();
        try {
          await txConn.beginTransaction();
          const txClient = wrapMysqlConnection(txConn);
          const result = await fn(txClient);
          await txConn.commit();
          return result;
        } catch (err) {
          await txConn.rollback();
          throw err;
        } finally {
          txConn.release();
        }
      }
      return fn(client);
    },
  };
  return client;
}

function wrapSqlite(db: DatabaseSyncType): DbClient {
  const client: DbClient = {
    driver: 'sqlite',
    async query<T = Record<string, any>>(sql: string, params: any[] = []): Promise<T[]> {
      const stmt = db.prepare(sql);
      const rows = stmt.all(...params) as T[];
      return rows;
    },
    async queryOne<T = Record<string, any>>(sql: string, params: any[] = []): Promise<T | null> {
      const stmt = db.prepare(sql);
      const row = stmt.get(...params) as T | undefined;
      return row ?? null;
    },
    async execute(sql: string, params: any[] = []): Promise<QueryResult> {
      const stmt = db.prepare(sql);
      const res = stmt.run(...params);
      return {
        insertId: Number(res.lastInsertRowid || 0),
        affectedRows: Number(res.changes || 0),
      };
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      db.exec('BEGIN IMMEDIATE');
      try {
        const res = await fn(client);
        db.exec('COMMIT');
        return res;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
  };
  return client;
}

export async function initDatabase(): Promise<DbClient> {
  if (activeDb) return activeDb;

  const dbHost = process.env.DB_HOST?.trim();
  const dbName = process.env.DB_NAME?.trim();
  const dbUser = process.env.DB_USERNAME?.trim();
  const dbPass = process.env.DB_PASSWORD ?? '';
  const dbPort = Number(process.env.DB_PORT || 3306);

  if (dbHost && dbName && dbUser) {
    mysqlPool = mysql.createPool({
      host: dbHost,
      port: dbPort,
      database: dbName,
      user: dbUser,
      password: dbPass,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      decimalNumbers: true,
      dateStrings: true,
    });
    const client = wrapMysqlConnection(mysqlPool);
    for (const ddl of MYSQL_MIGRATIONS) {
      await client.execute(ddl);
    }
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      await client.execute(
        'INSERT IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)',
        [k, v],
      );
    }
    await runVersionedMigrations(client);
    activeDb = client;
    console.log(`[HOOR-2027] Connected to MySQL (${dbHost}:${dbPort}/${dbName}) and auto-migrated schema.`);
    return activeDb;
  }

  // Zero-config local SQL database used ONLY when MySQL env vars are not set yet.
  let DatabaseSyncCtor: typeof DatabaseSyncType;
  try {
    ({ DatabaseSync: DatabaseSyncCtor } = await import('node:sqlite'));
  } catch {
    throw new Error(
      'Built-in node:sqlite requires Node.js >= 22.5, or configure MySQL (DB_HOST, DB_NAME, DB_USERNAME, DB_PASSWORD) in environment variables.',
    );
  }
  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const sqlitePath = path.join(dataDir, 'hoor2027.sqlite');
  sqliteDb = new DatabaseSyncCtor(sqlitePath);
  sqliteDb.exec('PRAGMA journal_mode = WAL;');
  sqliteDb.exec('PRAGMA foreign_keys = ON;');
  for (const ddl of SQLITE_MIGRATIONS) {
    sqliteDb.exec(ddl);
  }
  const client = wrapSqlite(sqliteDb);
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    await client.execute(
      'INSERT OR IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)',
      [k, v],
    );
  }
  await runVersionedMigrations(client);
  activeDb = client;
  console.log(
    '[HOOR-2027] DB_HOST not configured in .env; using local SQLite store (data/hoor2027.sqlite). Set DB_HOST, DB_NAME, DB_USERNAME, DB_PASSWORD in .env for MySQL.',
  );
  return activeDb;
}

export function getDb(): DbClient {
  if (!activeDb) {
    throw new Error('Database has not been initialized yet.');
  }
  return activeDb;
}

export function toSqlDate(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
}

export function parseSqlDate(val: string | Date | null | undefined): Date | null {
  if (!val) return null;
  if (val instanceof Date) return val;
  const normalized = String(val).replace(' ', 'T');
  const withZone = normalized.endsWith('Z') ? normalized : `${normalized}Z`;
  const d = new Date(withZone);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function roundMoney(n: number): number {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export async function getSetting(key: string, db: DbClient = getDb()): Promise<string> {
  const row = await db.queryOne<{ setting_value: string }>(
    'SELECT setting_value FROM settings WHERE setting_key = ?',
    [key],
  );
  return row ? row.setting_value : (DEFAULT_SETTINGS[key] ?? '');
}

export async function getAllSettings(db: DbClient = getDb()): Promise<Record<string, string>> {
  const rows = await db.query<{ setting_key: string; setting_value: string }>(
    'SELECT setting_key, setting_value FROM settings',
  );
  const map: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    map[r.setting_key] = r.setting_value;
  }
  return map;
}

export async function setSetting(key: string, value: string, db: DbClient = getDb()): Promise<void> {
  if (db.driver === 'mysql') {
    await db.execute(
      'INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)',
      [key, value],
    );
  } else {
    await db.execute(
      'INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value',
      [key, value],
    );
  }
}
