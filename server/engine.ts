import { getAllSettings, getDb, parseSqlDate, roundMoney, toSqlDate } from './db';
import type { DbClient } from './db';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

let earningsRunning = false;

/**
 * Credits any due 24-hour daily plan earnings into users' Wallet Balance.
 * Runs on an interval and on demand when dashboards/plans/withdrawals are loaded.
 */
export async function processDueEarnings(): Promise<number> {
  if (earningsRunning) return 0;
  earningsRunning = true;
  let totalCreditedEvents = 0;

  try {
    const db = getDb();
    const now = new Date();
    const nowStr = toSqlDate(now);

    const duePlans = await db.query<Record<string, any>>(
      `SELECT id, user_id, plan_name, daily_earning, duration_days, days_paid, total_earned, next_earning_at
       FROM user_plans
       WHERE status = 'active' AND next_earning_at IS NOT NULL AND next_earning_at <= ?
       ORDER BY id ASC`,
      [nowStr],
    );

    for (const plan of duePlans) {
      await db.transaction(async (tx) => {
        const fresh = await tx.queryOne<Record<string, any>>(
          `SELECT * FROM user_plans WHERE id = ? AND status = 'active'`,
          [plan.id],
        );
        if (!fresh) return;

        let daysPaid = Number(fresh.days_paid || 0);
        const durationDays = Number(fresh.duration_days || 0);
        const dailyEarning = roundMoney(Number(fresh.daily_earning || 0));
        let totalEarned = roundMoney(Number(fresh.total_earned || 0));
        let nextDate = parseSqlDate(fresh.next_earning_at);
        if (!nextDate) return;

        let creditedInLoop = 0;
        while (daysPaid < durationDays && nextDate.getTime() <= now.getTime()) {
          daysPaid += 1;
          totalEarned = roundMoney(totalEarned + dailyEarning);
          creditedInLoop += 1;

          await tx.execute(
            'UPDATE users SET wallet_balance = ROUND(wallet_balance + ?, 2), updated_at = ? WHERE id = ?',
            [dailyEarning, nowStr, fresh.user_id],
          );

          await tx.execute(
            `INSERT INTO transactions (user_id, type, direction, balance_type, amount, meta_json, description, status, created_at)
             VALUES (?, 'plan_earning', 'credit', 'wallet', ?, ?, ?, 'completed', ?)`,
            [
              fresh.user_id,
              dailyEarning,
              JSON.stringify({
                user_plan_id: Number(fresh.id),
                plan_name: fresh.plan_name,
                day_number: daysPaid,
                duration_days: durationDays,
              }),
              `Daily earning (${daysPaid}/${durationDays}) — ${fresh.plan_name}`,
              toSqlDate(nextDate),
            ],
          );

          nextDate = new Date(nextDate.getTime() + TWENTY_FOUR_HOURS_MS);
        }

        if (creditedInLoop > 0) {
          totalCreditedEvents += creditedInLoop;
          const isDone = daysPaid >= durationDays;
          await tx.execute(
            `UPDATE user_plans
             SET days_paid = ?, total_earned = ?, status = ?, next_earning_at = ?, completed_at = ?
             WHERE id = ?`,
            [
              daysPaid,
              totalEarned,
              isDone ? 'completed' : 'active',
              isDone ? null : toSqlDate(nextDate),
              isDone ? nowStr : null,
              fresh.id,
            ],
          );
        }
      });
    }
  } catch (err) {
    console.error('[HOOR-2027] processDueEarnings error:', err);
  } finally {
    earningsRunning = false;
  }
  return totalCreditedEvents;
}

/**
 * 3-Level Referral Commission Engine.
 * EXACT BUSINESS RULES:
 * 1. Commission is paid ONLY on the downline user's APPROVED DEPOSIT amount.
 * 2. Commission is released ONLY when BOTH conditions are true for that downline user:
 *    - Downline has at least one approved deposit, AND
 *    - Downline has activated at least one investment plan themselves (activation_source = 'user').
 * 3. Team Leader Plans (admin-activated, activation_source = 'team_leader') give ZERO upline commission
 *    and do NOT unlock commissions on deposits.
 */
export async function processEligibleReferralCommissions(
  downlineUserId: number,
  tx: DbClient = getDb(),
): Promise<number> {
  const userActivatedPlan = await tx.queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM user_plans WHERE user_id = ? AND activation_source = 'user'`,
    [downlineUserId],
  );
  if (!userActivatedPlan || Number(userActivatedPlan.cnt) < 1) {
    return 0;
  }

  const downlineUser = await tx.queryOne<Record<string, any>>(
    'SELECT id, full_name, referred_by_id FROM users WHERE id = ?',
    [downlineUserId],
  );
  if (!downlineUser || !downlineUser.referred_by_id) {
    return 0;
  }

  const approvedDeposits = await tx.query<Record<string, any>>(
    `SELECT id, amount FROM deposits WHERE user_id = ? AND status = 'approved' ORDER BY id ASC`,
    [downlineUserId],
  );
  if (approvedDeposits.length === 0) {
    return 0;
  }

  const settings = await getAllSettings(tx);
  const levelPercents = [
    { level: 1, percent: Number(settings.referral_l1_percent ?? 10) },
    { level: 2, percent: Number(settings.referral_l2_percent ?? 2) },
    { level: 3, percent: Number(settings.referral_l3_percent ?? 1) },
  ];

  // Resolve upline chain up to 3 levels safely (prevent cycles)
  const uplines: Array<{ level: number; percent: number; uplineId: number }> = [];
  const visited = new Set<number>([Number(downlineUserId)]);
  let currentRefId: number | null = Number(downlineUser.referred_by_id);

  for (const cfg of levelPercents) {
    if (!currentRefId || visited.has(currentRefId)) break;
    const uplineRow: { id: number; referred_by_id: number | null } | null =
      await tx.queryOne<{ id: number; referred_by_id: number | null }>(
        'SELECT id, referred_by_id FROM users WHERE id = ?',
        [currentRefId],
      );
    if (!uplineRow) break;
    visited.add(Number(uplineRow.id));
    if (cfg.percent > 0) {
      uplines.push({ level: cfg.level, percent: cfg.percent, uplineId: Number(uplineRow.id) });
    }
    currentRefId = uplineRow.referred_by_id ? Number(uplineRow.referred_by_id) : null;
  }

  if (uplines.length === 0) return 0;

  let paidCount = 0;
  const nowStr = toSqlDate();

  for (const dep of approvedDeposits) {
    const depAmount = roundMoney(Number(dep.amount || 0));
    if (depAmount <= 0) continue;

    for (const u of uplines) {
      const existing = await tx.queryOne<{ id: number }>(
        'SELECT id FROM referral_commissions WHERE deposit_id = ? AND level = ?',
        [dep.id, u.level],
      );
      if (existing) continue;

      const commAmount = roundMoney((depAmount * u.percent) / 100);
      if (commAmount <= 0) continue;

      await tx.execute(
        `INSERT INTO referral_commissions (deposit_id, upline_id, downline_id, level, deposit_amount, percent, commission_amount, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [dep.id, u.uplineId, downlineUserId, u.level, depAmount, u.percent, commAmount, nowStr],
      );

      await tx.execute(
        'UPDATE users SET wallet_balance = ROUND(wallet_balance + ?, 2), updated_at = ? WHERE id = ?',
        [commAmount, nowStr, u.uplineId],
      );

      await tx.execute(
        `INSERT INTO transactions (user_id, type, direction, balance_type, amount, meta_json, description, status, created_at)
         VALUES (?, 'referral_commission', 'credit', 'wallet', ?, ?, ?, 'completed', ?)`,
        [
          u.uplineId,
          commAmount,
          JSON.stringify({
            level: u.level,
            percent: u.percent,
            deposit_id: Number(dep.id),
            deposit_amount: depAmount,
            downline_id: downlineUserId,
            downline_name: downlineUser.full_name,
          }),
          `Level ${u.level} (${u.percent}%) commission from ${downlineUser.full_name}'s deposit`,
          nowStr,
        ],
      );

      paidCount += 1;
    }
  }

  return paidCount;
}

export async function getDownlineTeam(rootUserId: number, db: DbClient = getDb()) {
  const levels: Record<1 | 2 | 3, Array<Record<string, any>>> = { 1: [], 2: [], 3: [] };
  let frontier: number[] = [rootUserId];
  const seen = new Set<number>([rootUserId]);

  for (const level of [1, 2, 3] as const) {
    if (frontier.length === 0) break;
    const placeholders = frontier.map(() => '?').join(',');
    const rows = await db.query<Record<string, any>>(
      `SELECT id, full_name, mobile, refer_code, referred_by_id, is_banned, deposit_balance, wallet_balance, avatar_seed, created_at
       FROM users WHERE referred_by_id IN (${placeholders}) ORDER BY id DESC`,
      frontier,
    );
    const nextFrontier: number[] = [];

    for (const row of rows) {
      const uid = Number(row.id);
      if (seen.has(uid)) continue;
      seen.add(uid);
      nextFrontier.push(uid);

      const depRow = await db.queryOne<{ total: number }>(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM deposits WHERE user_id = ? AND status = 'approved'`,
        [uid],
      );
      const activePlanRow = await db.queryOne<{ cnt: number; invested: number }>(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(price), 0) AS invested FROM user_plans WHERE user_id = ? AND status = 'active'`,
        [uid],
      );
      const earningsRow = await db.queryOne<{ total: number }>(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = ? AND direction = 'credit' AND balance_type = 'wallet'`,
        [uid],
      );
      const commRow = await db.queryOne<{ total: number }>(
        `SELECT COALESCE(SUM(commission_amount), 0) AS total FROM referral_commissions WHERE upline_id = ? AND downline_id = ? AND level = ?`,
        [rootUserId, uid, level],
      );
      const subTeamRow = await db.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM users WHERE referred_by_id = ?',
        [uid],
      );

      levels[level].push({
        id: uid,
        level,
        full_name: row.full_name,
        mobile: row.mobile,
        refer_code: row.refer_code,
        avatar_seed: row.avatar_seed,
        join_date: row.created_at,
        deposit_balance: Number(row.deposit_balance || 0),
        wallet_balance: Number(row.wallet_balance || 0),
        total_deposit: Number(depRow?.total || 0),
        active_plans_count: Number(activePlanRow?.cnt || 0),
        active_invested: Number(activePlanRow?.invested || 0),
        total_earnings: Number(earningsRow?.total || 0),
        commission_generated: Number(commRow?.total || 0),
        direct_team_size: Number(subTeamRow?.cnt || 0),
        is_banned: Boolean(Number(row.is_banned || 0)),
      });
    }

    frontier = nextFrontier;
  }

  const levelTotals = await db.query<{ level: number; total: number }>(
    `SELECT level, COALESCE(SUM(commission_amount), 0) AS total
     FROM referral_commissions WHERE upline_id = ? GROUP BY level`,
    [rootUserId],
  );
  const commissionByLevel: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
  for (const row of levelTotals) {
    const lv = Number(row.level);
    if (lv === 1 || lv === 2 || lv === 3) {
      commissionByLevel[lv] = Number(row.total || 0);
    }
  }

  return {
    levels,
    counts: {
      1: levels[1].length,
      2: levels[2].length,
      3: levels[3].length,
      total: levels[1].length + levels[2].length + levels[3].length,
    },
    commissionByLevel,
    totalCommission: roundMoney(commissionByLevel[1] + commissionByLevel[2] + commissionByLevel[3]),
  };
}

export async function getUserFullDetailsForAdmin(userId: number, db: DbClient = getDb()) {
  const user = await db.queryOne<Record<string, any>>(
    `SELECT id, full_name, mobile, refer_code, referred_by_id, role, is_banned, deposit_balance, wallet_balance,
            avatar_seed, withdraw_method_id, withdraw_method_name, withdraw_account_number, withdraw_account_title, created_at
     FROM users WHERE id = ?`,
    [userId],
  );
  if (!user) return null;

  let upline: Record<string, any> | null = null;
  if (user.referred_by_id) {
    upline = await db.queryOne<Record<string, any>>(
      'SELECT id, full_name, mobile, refer_code FROM users WHERE id = ?',
      [user.referred_by_id],
    );
  }

  const depositsSum = await db.queryOne<{ total: number }>(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM deposits WHERE user_id = ? AND status = 'approved'`,
    [userId],
  );
  const withdrawalsSum = await db.queryOne<{ total: number; net_total: number; tax_total: number }>(
    `SELECT COALESCE(SUM(requested_amount), 0) AS total,
            COALESCE(SUM(net_amount), 0) AS net_total,
            COALESCE(SUM(tax_amount), 0) AS tax_total
     FROM withdrawals WHERE user_id = ? AND status = 'approved'`,
    [userId],
  );
  const earningsSum = await db.queryOne<{ total: number }>(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = ? AND type = 'plan_earning'`,
    [userId],
  );
  const promoSum = await db.queryOne<{ total: number }>(
    `SELECT COALESCE(SUM(reward_amount), 0) AS total FROM promo_redemptions WHERE user_id = ?`,
    [userId],
  );
  const allPlans = await db.query<Record<string, any>>(
    'SELECT * FROM user_plans WHERE user_id = ? ORDER BY id DESC',
    [userId],
  );
  const team = await getDownlineTeam(userId, db);

  return {
    user: {
      ...user,
      id: Number(user.id),
      is_banned: Boolean(Number(user.is_banned || 0)),
      deposit_balance: Number(user.deposit_balance || 0),
      wallet_balance: Number(user.wallet_balance || 0),
    },
    upline,
    totals: {
      total_deposits: Number(depositsSum?.total || 0),
      total_withdrawals: Number(withdrawalsSum?.total || 0),
      total_withdrawals_net: Number(withdrawalsSum?.net_total || 0),
      total_withdrawals_tax: Number(withdrawalsSum?.tax_total || 0),
      total_plan_earnings: Number(earningsSum?.total || 0),
      total_promo_rewards: Number(promoSum?.total || 0),
      total_referral_commission: team.totalCommission,
    },
    active_plans: allPlans.filter((p) => p.status === 'active'),
    expired_plans: allPlans.filter((p) => p.status !== 'active'),
    team,
  };
}
