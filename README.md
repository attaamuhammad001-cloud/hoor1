# HOOR-2027 Investment Platform

A complete, production-ready investment platform with a Pakistani NFT visual theme, dual PKR balances (**Deposit Balance** & **Wallet/Withdrawal Balance**), tiered investment plans, 3-level referral commissions, promo codes, ImgBB image uploads, and a full Admin Panel.

## First-Account-Admin Rule
There is **no demo data** and **no hardcoded admin password**.
When the platform starts with an empty database, the **very first registered account** automatically becomes the **Administrator** (`role = 'admin'`). Every account registered after that is a standard user (`role = 'user'`).

## Environment Variables (`.env`)
Copy `.env.example` to `.env` and fill in your MySQL database credentials from your shared hosting control panel (cPanel / Plesk / Hostinger):

```env
PORT=3000
APP_URL=https://yourdomain.com
SESSION_SECRET=replace-with-a-long-random-secret

DB_HOST=localhost
DB_PORT=3306
DB_NAME=your_mysql_database_name
DB_USERNAME=your_mysql_username
DB_PASSWORD=your_mysql_password
```

## Automatic Database Migration
On first startup, the server connects to MySQL using your `.env` credentials and automatically creates all required tables (`users`, `sessions`, `plans`, `user_plans`, `payment_methods`, `deposits`, `withdrawals`, `transactions`, `referral_commissions`, `promo_codes`, `promo_redemptions`, `settings`).

A reference copy of the MySQL DDL is also included at `database/schema.sql`.

> Note: If `DB_HOST`, `DB_NAME`, and `DB_USERNAME` are left empty (for local preview before configuring MySQL), the server automatically falls back to a clean local SQLite database at `data/hoor2027.sqlite` with zero demo data. The moment MySQL credentials are provided in `.env`, MySQL is used automatically with no code changes.

## ImgBB Setup (Image Uploads)
1. Register your first account (Admin).
2. Open **Admin Panel → Settings**.
3. Paste your **ImgBB API key** and save.
4. All image uploads (deposit screenshots, payment method logos, plan artwork) will upload to ImgBB and store the returned URL in the database.

## Build & Run Commands
```bash
npm install
npm run build
npm start
```
For local development:
```bash
npm run dev
```

## Key Business Rules Implemented
1. **Two balances only**: Deposit Balance (for activating plans) and Wallet/Withdrawal Balance (all earnings & withdrawable funds).
2. **Plan first earning**: Admin selects **Instant** or **After 24 Hours** per plan; daily earnings credit every 24 hours thereafter.
3. **Deposit flow**: Amount (admin-editable quick bubbles) → Method → Account number (copyable; holder name shown only if set by admin) → ImgBB screenshot → Admin approval.
4. **Withdrawal rules**: Requires bound withdrawal account (separate withdrawal methods) and at least 1 active plan. Withdrawal tax is **hidden** on the withdrawal form and clearly displayed in Withdrawal/Transaction History. Rejections automatically refund Wallet Balance.
5. **3-Level Referrals (10% / 2% / 1%)**: Paid strictly on approved downline deposits **only after** the downline user has both an approved deposit and at least one self-activated investment plan.
6. **Team Leader Plan (Admin)**: Direct plan activation by phone number with **zero upline commission** and no Deposit Balance requirement.
7. **Admin Tools**: 10-users-per-page numbered pagination, full user detail view, balance adjustment, copy buttons on key details, and **Login as User** available on both the Users and Withdrawals pages with a one-click return bar.
