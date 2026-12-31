import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createChatHub } from './server/chatWs';
import type { ChatMessageDto } from './server/chatWs';
import {
  getAllSettings,
  getDb,
  getSetting,
  initDatabase,
  parseSqlDate,
  roundMoney,
  setSetting,
  toSqlDate,
} from './server/db';
import {
  clearSessionCookie,
  extractToken,
  generateReferCode,
  generateSessionToken,
  hashPassword,
  hashToken,
  isSafeImageUrl,
  normalizeMobile,
  sanitizeUser,
  SESSION_TTL_DAYS,
  setSessionCookie,
  verifyPassword,
} from './server/security';
import {
  getDownlineTeam,
  getUserFullDetailsForAdmin,
  processDueEarnings,
  processEligibleReferralCommissions,
} from './server/engine';

interface AuthedRequest extends Request {
  authToken?: string;
  authTokenHash?: string;
  currentUser?: ReturnType<typeof sanitizeUser>;
  adminActorId?: number | null;
  realUser?: ReturnType<typeof sanitizeUser>;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed (PNG, JPG, WEBP, GIF).'));
    }
  },
});

async function resolveSession(req: AuthedRequest, _res: Response, next: NextFunction) {
  try {
    const token = extractToken(req);
    if (!token) return next();

    const db = getDb();
    const tokenHash = hashToken(token);
    const nowStr = toSqlDate();

    const session = await db.queryOne<Record<string, any>>(
      'SELECT * FROM sessions WHERE token_hash = ? AND expires_at > ?',
      [tokenHash, nowStr],
    );
    if (!session) return next();

    const userRow = await db.queryOne<Record<string, any>>(
      'SELECT * FROM users WHERE id = ?',
      [session.user_id],
    );
    if (!userRow) return next();

    req.authToken = token;
    req.authTokenHash = tokenHash;
    req.currentUser = sanitizeUser(userRow);
    req.adminActorId = session.admin_actor_id ? Number(session.admin_actor_id) : null;

    if (req.adminActorId) {
      const adminRow = await db.queryOne<Record<string, any>>(
        'SELECT * FROM users WHERE id = ?',
        [req.adminActorId],
      );
      req.realUser = adminRow ? sanitizeUser(adminRow) : req.currentUser;
    } else {
      req.realUser = req.currentUser;
    }

    next();
  } catch (err) {
    next(err);
  }
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    return res.status(401).json({ error: 'Please sign in to continue.' });
  }
  const isImpersonating = Boolean(req.adminActorId && req.realUser?.role === 'admin');
  if (req.currentUser.is_banned && !isImpersonating) {
    clearSessionCookie(req, res);
    if (req.authTokenHash) {
      void getDb().execute('DELETE FROM sessions WHERE token_hash = ?', [req.authTokenHash]).catch(() => {});
    }
    return res.status(403).json({
      error: 'Your account has been banned by the administrator.',
      banned: true,
    });
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.realUser || req.realUser.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  next();
}

function safeOriginCheck(req: AuthedRequest, res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next();
  // Requests carrying Authorization Bearer header are not vulnerable to CSRF cookies.
  if (req.headers.authorization?.startsWith('Bearer ')) return next();
  if (req.headers['x-requested-with'] === 'HOOR2027') return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const expectedHost = forwardedHost || String(req.headers.host || '');
    if (originHost === expectedHost) return next();
  } catch {
    // fall through
  }
  return res.status(403).json({ error: 'Invalid request origin.' });
}

function parseQuickAmounts(raw: string): number[] {
  return String(raw || '')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
}

function parseWithdrawalRulesList(raw: string): string[] {
  return String(raw || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\d+[\.\)\-]\s*/, '').trim())
    .filter(Boolean);
}

async function createUniqueReferCode(db = getDb()): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const code = generateReferCode();
    const exists = await db.queryOne<{ id: number }>(
      'SELECT id FROM users WHERE refer_code = ?',
      [code],
    );
    if (!exists) return code;
  }
  return `HOOR${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

function safeExternalUrl(raw: string | null | undefined): string {
  let trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) && /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$)/.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

async function buildPublicSettings() {
  const s = await getAllSettings();
  const db = getDb();
  const minPlanRow = await db.queryOne<{ min_price: number | null }>(
    'SELECT MIN(price) AS min_price FROM plans WHERE is_active = 1',
  );
  const quick = parseQuickAmounts(s.quick_amounts);
  const minDeposit = quick.length > 0 ? quick[0] : 500;
  const rawFreeReward = s.free_reward_amount;
  const freeRewardAmount =
    rawFreeReward !== undefined && rawFreeReward !== '' && Number.isFinite(Number(rawFreeReward))
      ? Math.max(0, Number(rawFreeReward))
      : 50;
  return {
    site_name: s.site_name || 'HOOR-2027',
    site_logo_url: s.site_logo_url || '/assets/aistudio/unnamed_ee986d89.jpg',
    quick_amounts: quick,
    withdrawal_rules: parseWithdrawalRulesList(s.withdrawal_rules),
    min_withdrawal: Number(s.min_withdrawal || 300),
    min_deposit: minDeposit,
    min_plan_price: Number(minPlanRow?.min_price || minDeposit),
    referral_l1_percent: Number(s.referral_l1_percent || 10),
    referral_l2_percent: Number(s.referral_l2_percent || 2),
    referral_l3_percent: Number(s.referral_l3_percent || 1),
    support_info: s.support_info || '',
    free_reward_amount: freeRewardAmount,
    whatsapp_channel_url: safeExternalUrl(s.whatsapp_channel_url),
    certificate_1_url: isSafeImageUrl(s.certificate_1_url) ? s.certificate_1_url.trim() : '',
    certificate_2_url: isSafeImageUrl(s.certificate_2_url) ? s.certificate_2_url.trim() : '',
    imgbb_configured: Boolean(
      (s.imgbb_api_key && s.imgbb_api_key.trim().length > 0) ||
        (process.env.IMGBB_API_KEY && process.env.IMGBB_API_KEY.trim().length > 0),
    ),
  };
}

async function startServer() {
  await initDatabase();
  await processDueEarnings();

  // Process due 24-hour earnings automatically every 60 seconds
  setInterval(() => {
    void processDueEarnings();
  }, 60 * 1000);

  const app = express();
  const httpServer = http.createServer(app);
  const chatHub = createChatHub(httpServer);
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use('/api', safeOriginCheck);
  app.use('/api', resolveSession);

  // =====================================================================
  // PUBLIC CONFIG
  // =====================================================================
  app.get('/api/public-config', async (_req, res) => {
    try {
      const db = getDb();
      const userCount = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users');
      const settings = await buildPublicSettings();
      res.json({
        ...settings,
        has_users: Number(userCount?.cnt || 0) > 0,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load config.' });
    }
  });

  // =====================================================================
  // AUTH ROUTES (First Registered Account = Admin)
  // =====================================================================
  app.post('/api/auth/register', async (req: AuthedRequest, res) => {
    try {
      const fullName = String(req.body?.full_name || '').trim();
      const mobile = normalizeMobile(req.body?.mobile || '');
      const password = String(req.body?.password || '');
      const referCodeInput = String(req.body?.refer_code || '').trim().toUpperCase();

      if (fullName.length < 2) {
        return res.status(400).json({ error: 'Please enter your full name.' });
      }
      if (mobile.length < 10 || mobile.length > 15) {
        return res.status(400).json({ error: 'Please enter a valid mobile number (10–15 digits).' });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
      }

      const db = getDb();
      const existing = await db.queryOne<{ id: number }>(
        'SELECT id FROM users WHERE mobile = ?',
        [mobile],
      );
      if (existing) {
        return res.status(409).json({ error: 'This mobile number is already registered. Please sign in.' });
      }

      let referredById: number | null = null;
      if (referCodeInput) {
        const referrer = await db.queryOne<{ id: number }>(
          'SELECT id FROM users WHERE UPPER(refer_code) = ?',
          [referCodeInput],
        );
        if (!referrer) {
          return res.status(400).json({ error: 'Invalid referral code. Leave it blank or enter a valid code.' });
        }
        referredById = Number(referrer.id);
      }

      const passwordHash = await hashPassword(password);
      const myReferCode = await createUniqueReferCode(db);
      const nowStr = toSqlDate();
      const avatarSeed = `${myReferCode}-${Date.now().toString(36)}`;

      const created = await db.transaction(async (tx) => {
        // FIRST REGISTERED ACCOUNT RULE: If 0 users exist, this account becomes Admin.
        const countRow = await tx.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users');
        const isFirstUser = Number(countRow?.cnt || 0) === 0;
        const role = isFirstUser ? 'admin' : 'user';

        const result = await tx.execute(
          `INSERT INTO users (full_name, mobile, password_hash, refer_code, referred_by_id, role, deposit_balance, wallet_balance, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)`,
          [fullName, mobile, passwordHash, myReferCode, referredById, role, avatarSeed, nowStr, nowStr],
        );
        const userRow = await tx.queryOne<Record<string, any>>(
          'SELECT * FROM users WHERE id = ?',
          [result.insertId],
        );
        const token = generateSessionToken();
        const expiresAt = toSqlDate(new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000));
        await tx.execute(
          'INSERT INTO sessions (token_hash, user_id, admin_actor_id, expires_at, created_at) VALUES (?, ?, NULL, ?, ?)',
          [hashToken(token), result.insertId, expiresAt, nowStr],
        );
        return { user: sanitizeUser(userRow), token };
      });

      setSessionCookie(req, res, created.token);
      res.status(201).json({
        user: created.user,
        token: created.token,
        is_impersonating: false,
      });
    } catch (err: any) {
      if (String(err?.message || '').toLowerCase().includes('unique') || err?.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ error: 'This mobile number is already registered.' });
      }
      res.status(500).json({ error: err.message || 'Registration failed.' });
    }
  });

  app.post('/api/auth/login', async (req: AuthedRequest, res) => {
    try {
      const mobile = normalizeMobile(req.body?.mobile || '');
      const password = String(req.body?.password || '');

      if (!mobile || !password) {
        return res.status(400).json({ error: 'Please enter your mobile number and password.' });
      }

      const db = getDb();
      const userRow = await db.queryOne<Record<string, any>>(
        'SELECT * FROM users WHERE mobile = ?',
        [mobile],
      );
      if (!userRow) {
        return res.status(401).json({ error: 'No account found with this mobile number.' });
      }

      const valid = await verifyPassword(password, userRow.password_hash);
      if (!valid) {
        return res.status(401).json({ error: 'Incorrect password. Please try again.' });
      }

      if (Boolean(Number(userRow.is_banned || 0))) {
        return res.status(403).json({
          error: 'Your account has been banned by the administrator. Please contact support for assistance.',
          banned: true,
        });
      }

      const token = generateSessionToken();
      const nowStr = toSqlDate();
      const expiresAt = toSqlDate(new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000));
      await db.execute(
        'INSERT INTO sessions (token_hash, user_id, admin_actor_id, expires_at, created_at) VALUES (?, ?, NULL, ?, ?)',
        [hashToken(token), userRow.id, expiresAt, nowStr],
      );

      setSessionCookie(req, res, token);
      res.json({
        user: sanitizeUser(userRow),
        token,
        is_impersonating: false,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Sign in failed.' });
    }
  });

  app.post('/api/auth/logout', async (req: AuthedRequest, res) => {
    try {
      if (req.authTokenHash) {
        await getDb().execute('DELETE FROM sessions WHERE token_hash = ?', [req.authTokenHash]);
      }
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Logout failed.' });
    }
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res) => {
    await processDueEarnings();
    const fresh = await getDb().queryOne<Record<string, any>>(
      'SELECT * FROM users WHERE id = ?',
      [req.currentUser!.id],
    );
    const settings = await buildPublicSettings();
    res.json({
      user: sanitizeUser(fresh),
      token: req.authToken || null,
      is_impersonating: Boolean(req.adminActorId && req.realUser?.role === 'admin'),
      admin_user: req.adminActorId && req.realUser?.role === 'admin' ? req.realUser : null,
      settings,
    });
  });

  app.post('/api/auth/return-admin', requireAuth, async (req: AuthedRequest, res) => {
    try {
      if (!req.adminActorId || req.realUser?.role !== 'admin') {
        return res.status(403).json({ error: 'Not currently viewing as another user.' });
      }
      const db = getDb();
      await db.execute(
        'UPDATE sessions SET user_id = ?, admin_actor_id = NULL WHERE token_hash = ?',
        [req.adminActorId, req.authTokenHash],
      );
      const adminRow = await db.queryOne<Record<string, any>>(
        'SELECT * FROM users WHERE id = ?',
        [req.adminActorId],
      );
      res.json({ user: sanitizeUser(adminRow), is_impersonating: false });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not return to admin panel.' });
    }
  });

  // =====================================================================
  // IMGBB IMAGE UPLOAD PROXY (SHARED FOR ALL WEBSITE UPLOADS)
  // =====================================================================
  const uploadBase64ToImgBB = async (
    base64Image: string,
  ): Promise<{ ok: true; url: string; display_url: string } | { ok: false; status: number; error: string }> => {
    const apiKey = (await getSetting('imgbb_api_key')).trim() || (process.env.IMGBB_API_KEY || '').trim();
    if (!apiKey) {
      return {
        ok: false,
        status: 400,
        error:
          'Image uploads are not configured yet. Please set the ImgBB API key in Admin Panel → Settings.',
      };
    }

    const cleaned = base64Image.trim();
    if (!cleaned) {
      return { ok: false, status: 400, error: 'No image file provided.' };
    }

    const form = new URLSearchParams();
    form.append('key', apiKey);
    form.append('image', cleaned);

    const response = await fetch('https://api.imgbb.com/1/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });

    const payload = (await response.json().catch(() => ({}))) as any;
    const rawUrl = String(payload?.data?.url || '').trim();
    const rawDisplayUrl = String(payload?.data?.display_url || rawUrl).trim();
    if (!response.ok || !payload?.success || !rawUrl || !isSafeImageUrl(rawUrl)) {
      const msg =
        payload?.error?.message ||
        'ImgBB rejected the image upload. Verify your ImgBB API key in Admin Panel Settings.';
      return { ok: false, status: 400, error: msg };
    }

    return {
      ok: true,
      url: rawUrl,
      display_url: isSafeImageUrl(rawDisplayUrl) ? rawDisplayUrl : rawUrl,
    };
  };

  app.post('/api/upload', requireAuth, (req, res, next) => {
    upload.single('image')(req, res, (err: any) => {
      if (err) return res.status(400).json({ error: err.message || 'Invalid image upload.' });
      next();
    });
  }, async (req: AuthedRequest, res) => {
    try {
      let base64Image = '';
      if (req.file) {
        base64Image = req.file.buffer.toString('base64');
      } else if (typeof req.body?.image_base64 === 'string' && req.body.image_base64.trim()) {
        base64Image = req.body.image_base64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
      } else {
        return res.status(400).json({ error: 'No image file provided.' });
      }

      const result = await uploadBase64ToImgBB(base64Image);
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }

      res.json({ url: result.url, display_url: result.display_url });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to upload image to ImgBB.' });
    }
  });

  // =====================================================================
  // USER DASHBOARD & DATA
  // =====================================================================
  app.get('/api/dashboard', requireAuth, async (req: AuthedRequest, res) => {
    try {
      await processDueEarnings();
      const db = getDb();
      const userId = req.currentUser!.id;
      const userRow = await db.queryOne<Record<string, any>>(
        'SELECT * FROM users WHERE id = ?',
        [userId],
      );
      const activePlans = await db.query<Record<string, any>>(
        `SELECT * FROM user_plans WHERE user_id = ? AND status = 'active' ORDER BY id DESC`,
        [userId],
      );
      const recentTransactions = await db.query<Record<string, any>>(
        `SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 6`,
        [userId],
      );
      const teamRow = await db.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM users WHERE referred_by_id = ?',
        [userId],
      );
      const earningsRow = await db.queryOne<{ total: number }>(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = ? AND direction = 'credit' AND balance_type = 'wallet'`,
        [userId],
      );
      const approvedRewardRow = await db.queryOne<{ id: number }>(
        `SELECT id FROM whatsapp_rewards WHERE user_id = ? AND status = 'approved' LIMIT 1`,
        [userId],
      );
      const latestRewardRow = await db.queryOne<{ status: string }>(
        `SELECT status FROM whatsapp_rewards WHERE user_id = ? ORDER BY id DESC LIMIT 1`,
        [userId],
      );
      const whatsappRewardStatus = approvedRewardRow
        ? 'approved'
        : (latestRewardRow?.status || 'none');
      const settings = await buildPublicSettings();

      res.json({
        user: sanitizeUser(userRow),
        active_plans: activePlans,
        recent_transactions: recentTransactions.map((t) => ({
          ...t,
          amount: Number(t.amount || 0),
          meta: t.meta_json ? safeJsonParse(t.meta_json) : null,
        })),
        stats: {
          direct_team: Number(teamRow?.cnt || 0),
          total_wallet_earnings: Number(earningsRow?.total || 0),
          active_plan_count: activePlans.length,
        },
        whatsapp_reward_status: whatsappRewardStatus,
        settings,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load dashboard.' });
    }
  });

  // =====================================================================
  // PLANS (User)
  // =====================================================================
  app.get('/api/plans', requireAuth, async (_req, res) => {
    try {
      const plans = await getDb().query<Record<string, any>>(
        'SELECT * FROM plans WHERE is_active = 1 ORDER BY price ASC, id ASC',
      );
      res.json({
        plans: plans.map((p) => ({
          ...p,
          id: Number(p.id),
          price: Number(p.price),
          daily_earning: Number(p.daily_earning),
          duration_days: Number(p.duration_days),
          total_return: Number(p.total_return),
          is_active: Boolean(p.is_active),
        })),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load plans.' });
    }
  });

  app.get('/api/my-plans', requireAuth, async (req: AuthedRequest, res) => {
    try {
      await processDueEarnings();
      const rows = await getDb().query<Record<string, any>>(
        'SELECT * FROM user_plans WHERE user_id = ? ORDER BY id DESC',
        [req.currentUser!.id],
      );
      res.json({ plans: rows });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load active plans.' });
    }
  });

  app.post('/api/plans/:id/activate', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const planId = Number(req.params.id);
      if (!Number.isInteger(planId) || planId <= 0) {
        return res.status(400).json({ error: 'Invalid plan selected.' });
      }
      const userId = req.currentUser!.id;
      const db = getDb();

      const outcome = await db.transaction(async (tx) => {
        const plan = await tx.queryOne<Record<string, any>>(
          'SELECT * FROM plans WHERE id = ? AND is_active = 1',
          [planId],
        );
        if (!plan) {
          throw { status: 404, message: 'This investment plan is no longer available.' };
        }
        const user = await tx.queryOne<Record<string, any>>(
          'SELECT * FROM users WHERE id = ?',
          [userId],
        );
        const price = roundMoney(Number(plan.price));
        const depositBalance = roundMoney(Number(user?.deposit_balance || 0));

        if (depositBalance < price) {
          throw {
            status: 400,
            message: `Insufficient Deposit Balance. You need Rs ${price.toLocaleString('en-PK')} to activate this plan. Please deposit first.`,
          };
        }

        const now = new Date();
        const nowStr = toSqlDate(now);
        const dailyEarning = roundMoney(Number(plan.daily_earning));
        const durationDays = Number(plan.duration_days);
        const totalReturn = roundMoney(dailyEarning * durationDays);
        const isInstant = plan.first_earning_type === 'instant';

        // Atomic balance check & deduct
        const deduct = await tx.execute(
          'UPDATE users SET deposit_balance = ROUND(deposit_balance - ?, 2), updated_at = ? WHERE id = ? AND deposit_balance >= ?',
          [price, nowStr, userId, price],
        );
        if (deduct.affectedRows === 0) {
          throw { status: 400, message: 'Insufficient Deposit Balance. Please deposit first.' };
        }

        let daysPaid = 0;
        let totalEarned = 0;
        let status = 'active';
        let nextEarningAt: string | null = toSqlDate(new Date(now.getTime() + 24 * 60 * 60 * 1000));
        let completedAt: string | null = null;

        if (isInstant) {
          daysPaid = 1;
          totalEarned = dailyEarning;
          if (durationDays <= 1) {
            status = 'completed';
            nextEarningAt = null;
            completedAt = nowStr;
          }
        }

        const upRes = await tx.execute(
          `INSERT INTO user_plans
            (user_id, plan_id, plan_name, plan_image_url, price, daily_earning, duration_days, total_return, first_earning_type, days_paid, total_earned, activation_source, status, started_at, next_earning_at, completed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'user', ?, ?, ?, ?)`,
          [
            userId,
            planId,
            plan.name,
            plan.image_url || null,
            price,
            dailyEarning,
            durationDays,
            totalReturn,
            plan.first_earning_type,
            daysPaid,
            totalEarned,
            status,
            nowStr,
            nextEarningAt,
            completedAt,
          ],
        );

        await tx.execute(
          `INSERT INTO transactions (user_id, type, direction, balance_type, amount, meta_json, description, status, created_at)
           VALUES (?, 'plan_activation', 'debit', 'deposit', ?, ?, ?, 'completed', ?)`,
          [
            userId,
            price,
            JSON.stringify({ plan_id: planId, user_plan_id: upRes.insertId, plan_name: plan.name }),
            `Activated plan: ${plan.name}`,
            nowStr,
          ],
        );

        if (isInstant) {
          await tx.execute(
            'UPDATE users SET wallet_balance = ROUND(wallet_balance + ?, 2), updated_at = ? WHERE id = ?',
            [dailyEarning, nowStr, userId],
          );
          await tx.execute(
            `INSERT INTO transactions (user_id, type, direction, balance_type, amount, meta_json, description, status, created_at)
             VALUES (?, 'plan_earning', 'credit', 'wallet', ?, ?, ?, 'completed', ?)`,
            [
              userId,
              dailyEarning,
              JSON.stringify({
                user_plan_id: upRes.insertId,
                plan_name: plan.name,
                day_number: 1,
                duration_days: durationDays,
                instant: true,
              }),
              `Instant first earning (1/${durationDays}) — ${plan.name}`,
              nowStr,
            ],
          );
        }

        // Release eligible 3-level referral commissions ONLY for user-activated plans!
        const commissionsPaid = await processEligibleReferralCommissions(userId, tx);

        const updatedUser = await tx.queryOne<Record<string, any>>(
          'SELECT * FROM users WHERE id = ?',
          [userId],
        );
        return {
          user: sanitizeUser(updatedUser),
          user_plan_id: upRes.insertId,
          instant_earning_credited: isInstant ? dailyEarning : 0,
          commissions_released: commissionsPaid,
        };
      });

      res.status(201).json(outcome);
    } catch (err: any) {
      if (err?.status) return res.status(err.status).json({ error: err.message });
      res.status(500).json({ error: err.message || 'Could not activate plan.' });
    }
  });

  // =====================================================================
  // DEPOSITS (User)
  // =====================================================================
  app.get('/api/payment-methods/deposit', requireAuth, async (_req, res) => {
    try {
      const methods = await getDb().query<Record<string, any>>(
        `SELECT * FROM payment_methods WHERE type = 'deposit' AND is_active = 1 ORDER BY id ASC`,
      );
      res.json({ methods });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load deposit methods.' });
    }
  });

  app.post('/api/deposits', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const amount = roundMoney(Number(req.body?.amount || 0));
      const methodId = Number(req.body?.method_id || 0);
      const screenshotUrl = String(req.body?.screenshot_url || '').trim();

      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ error: 'Please enter a valid deposit amount.' });
      }
      if (!methodId) {
        return res.status(400).json({ error: 'Please select a deposit method.' });
      }
      if (!isSafeImageUrl(screenshotUrl)) {
        return res.status(400).json({ error: 'Please upload your payment screenshot before submitting.' });
      }

      const db = getDb();
      const method = await db.queryOne<Record<string, any>>(
        `SELECT * FROM payment_methods WHERE id = ? AND type = 'deposit' AND is_active = 1`,
        [methodId],
      );
      if (!method) {
        return res.status(404).json({ error: 'Selected deposit method is unavailable.' });
      }

      const nowStr = toSqlDate();
      const result = await db.execute(
        `INSERT INTO deposits (user_id, amount, method_id, method_name, screenshot_url, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
        [req.currentUser!.id, amount, method.id, method.name, screenshotUrl, nowStr],
      );

      res.status(201).json({
        id: result.insertId,
        status: 'pending',
        message: 'Deposit request submitted! It will be added to your Deposit Balance once approved.',
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not submit deposit.' });
    }
  });

  app.get('/api/deposits/my', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const rows = await getDb().query<Record<string, any>>(
        'SELECT * FROM deposits WHERE user_id = ? ORDER BY id DESC',
        [req.currentUser!.id],
      );
      res.json({ deposits: rows });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load deposit history.' });
    }
  });

  // =====================================================================
  // WITHDRAWALS (User)
  // =====================================================================
  app.get('/api/payment-methods/withdrawal', requireAuth, async (_req, res) => {
    try {
      const methods = await getDb().query<Record<string, any>>(
        `SELECT * FROM payment_methods WHERE type = 'withdrawal' AND is_active = 1 ORDER BY id ASC`,
      );
      res.json({ methods });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load withdrawal methods.' });
    }
  });

  app.post('/api/withdrawals/bind-account', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const methodId = Number(req.body?.method_id || 0);
      const accountNumber = String(req.body?.account_number || '').trim();
      const accountTitle = String(req.body?.account_title || '').trim();

      if (!methodId) return res.status(400).json({ error: 'Please select a withdrawal method.' });
      if (accountNumber.length < 5) return res.status(400).json({ error: 'Please enter a valid account number.' });
      if (accountTitle.length < 2) return res.status(400).json({ error: 'Please enter the account title.' });

      const db = getDb();
      const method = await db.queryOne<Record<string, any>>(
        `SELECT * FROM payment_methods WHERE id = ? AND type = 'withdrawal' AND is_active = 1`,
        [methodId],
      );
      if (!method) return res.status(404).json({ error: 'Selected withdrawal method is unavailable.' });

      await db.execute(
        `UPDATE users SET withdraw_method_id = ?, withdraw_method_name = ?, withdraw_account_number = ?, withdraw_account_title = ?, updated_at = ?
         WHERE id = ?`,
        [method.id, method.name, accountNumber, accountTitle, toSqlDate(), req.currentUser!.id],
      );

      const updated = await db.queryOne<Record<string, any>>(
        'SELECT * FROM users WHERE id = ?',
        [req.currentUser!.id],
      );
      res.json({ user: sanitizeUser(updated), message: 'Withdrawal account saved successfully.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to bind withdrawal account.' });
    }
  });

  app.get('/api/withdrawals/info', requireAuth, async (req: AuthedRequest, res) => {
    try {
      await processDueEarnings();
      const db = getDb();
      const userId = req.currentUser!.id;
      const userRow = await db.queryOne<Record<string, any>>(
        'SELECT * FROM users WHERE id = ?',
        [userId],
      );
      const activePlanRow = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM user_plans WHERE user_id = ? AND status = 'active'`,
        [userId],
      );
      const settings = await buildPublicSettings();
      const methods = await db.query<Record<string, any>>(
        `SELECT * FROM payment_methods WHERE type = 'withdrawal' AND is_active = 1 ORDER BY id ASC`,
      );
      // IMPORTANT: NEVER send withdrawal_tax_percent on the withdrawal form endpoint!
      res.json({
        wallet_balance: Number(userRow?.wallet_balance || 0),
        bound_account: userRow?.withdraw_account_number
          ? {
              method_id: userRow.withdraw_method_id ? Number(userRow.withdraw_method_id) : null,
              method_name: userRow.withdraw_method_name,
              account_number: userRow.withdraw_account_number,
              account_title: userRow.withdraw_account_title,
            }
          : null,
        has_active_plan: Number(activePlanRow?.cnt || 0) > 0,
        active_plans_count: Number(activePlanRow?.cnt || 0),
        min_withdrawal: settings.min_withdrawal,
        withdrawal_rules: settings.withdrawal_rules,
        methods,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load withdrawal info.' });
    }
  });

  app.post('/api/withdrawals', requireAuth, async (req: AuthedRequest, res) => {
    try {
      await processDueEarnings();
      const requestedAmount = roundMoney(Number(req.body?.amount || 0));
      if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
        return res.status(400).json({ error: 'Please enter a valid withdrawal amount.' });
      }

      const db = getDb();
      const userId = req.currentUser!.id;

      const result = await db.transaction(async (tx) => {
        const user = await tx.queryOne<Record<string, any>>(
          'SELECT * FROM users WHERE id = ?',
          [userId],
        );
        if (!user) throw { status: 404, message: 'User not found.' };

        if (!user.withdraw_account_number || !user.withdraw_method_name || !user.withdraw_account_title) {
          throw { status: 400, message: 'Please bind your withdrawal account before requesting a withdrawal.' };
        }

        const activePlanRow = await tx.queryOne<{ cnt: number }>(
          `SELECT COUNT(*) AS cnt FROM user_plans WHERE user_id = ? AND status = 'active'`,
          [userId],
        );
        if (!activePlanRow || Number(activePlanRow.cnt) < 1) {
          throw {
            status: 400,
            message: 'An active investment plan is required before you can place a withdrawal.',
          };
        }

        const settings = await getAllSettings(tx);
        const minW = Number(settings.min_withdrawal || 300);
        if (requestedAmount < minW) {
          throw { status: 400, message: `Minimum withdrawal amount is Rs ${minW.toLocaleString('en-PK')}.` };
        }

        const deduct = await tx.execute(
          'UPDATE users SET wallet_balance = ROUND(wallet_balance - ?, 2), updated_at = ? WHERE id = ? AND wallet_balance >= ?',
          [requestedAmount, toSqlDate(), userId, requestedAmount],
        );
        if (deduct.affectedRows === 0) {
          throw { status: 400, message: 'Insufficient Wallet Balance.' };
        }

        const taxPercent = Number(settings.withdrawal_tax_percent || 0);
        const taxAmount = roundMoney((requestedAmount * taxPercent) / 100);
        const netAmount = roundMoney(requestedAmount - taxAmount);
        const nowStr = toSqlDate();

        const wRes = await tx.execute(
          `INSERT INTO withdrawals
            (user_id, requested_amount, tax_percent, tax_amount, net_amount, method_id, method_name, account_number, account_title, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
          [
            userId,
            requestedAmount,
            taxPercent,
            taxAmount,
            netAmount,
            user.withdraw_method_id || null,
            user.withdraw_method_name,
            user.withdraw_account_number,
            user.withdraw_account_title,
            nowStr,
          ],
        );

        await tx.execute(
          `INSERT INTO transactions (user_id, type, direction, balance_type, amount, meta_json, description, status, created_at)
           VALUES (?, 'withdrawal', 'debit', 'wallet', ?, ?, ?, 'pending', ?)`,
          [
            userId,
            requestedAmount,
            JSON.stringify({
              withdrawal_id: wRes.insertId,
              requested_amount: requestedAmount,
              tax_percent: taxPercent,
              tax_amount: taxAmount,
              net_amount: netAmount,
              method_name: user.withdraw_method_name,
              account_number: user.withdraw_account_number,
            }),
            `Withdrawal to ${user.withdraw_method_name} (${user.withdraw_account_number})`,
            nowStr,
          ],
        );

        const freshUser = await tx.queryOne<Record<string, any>>(
          'SELECT * FROM users WHERE id = ?',
          [userId],
        );
        return {
          id: wRes.insertId,
          wallet_balance: Number(freshUser?.wallet_balance || 0),
          message: 'Withdrawal request submitted successfully. You can track it in Withdrawal History.',
        };
      });

      res.status(201).json(result);
    } catch (err: any) {
      if (err?.status) return res.status(err.status).json({ error: err.message });
      res.status(500).json({ error: err.message || 'Could not submit withdrawal.' });
    }
  });

  app.get('/api/withdrawals/my', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const rows = await getDb().query<Record<string, any>>(
        'SELECT * FROM withdrawals WHERE user_id = ? ORDER BY id DESC',
        [req.currentUser!.id],
      );
      res.json({ withdrawals: rows });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load withdrawal history.' });
    }
  });

  // =====================================================================
  // TRANSACTIONS & TEAM & PROMO CODES (User)
  // =====================================================================
  app.get('/api/transactions/my', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const typeFilter = String(req.query.type || '').trim();
      const db = getDb();
      let rows: Record<string, any>[];
      if (typeFilter && typeFilter !== 'all') {
        rows = await db.query(
          'SELECT * FROM transactions WHERE user_id = ? AND type = ? ORDER BY id DESC LIMIT 300',
          [req.currentUser!.id, typeFilter],
        );
      } else {
        rows = await db.query(
          'SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 300',
          [req.currentUser!.id],
        );
      }
      res.json({
        transactions: rows.map((t) => ({
          ...t,
          amount: Number(t.amount || 0),
          meta: t.meta_json ? safeJsonParse(t.meta_json) : null,
        })),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load transaction history.' });
    }
  });

  app.get('/api/team', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const team = await getDownlineTeam(req.currentUser!.id);
      const settings = await buildPublicSettings();
      res.json({
        refer_code: req.currentUser!.refer_code,
        rates: {
          1: settings.referral_l1_percent,
          2: settings.referral_l2_percent,
          3: settings.referral_l3_percent,
        },
        ...team,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load team data.' });
    }
  });

  app.post('/api/promo/redeem', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const codeInput = String(req.body?.code || '').trim().toUpperCase();
      if (!codeInput) return res.status(400).json({ error: 'Please enter a promo code.' });

      const userId = req.currentUser!.id;
      const db = getDb();

      const result = await db.transaction(async (tx) => {
        const promo = await tx.queryOne<Record<string, any>>(
          'SELECT * FROM promo_codes WHERE UPPER(code) = ?',
          [codeInput],
        );
        if (!promo) throw { status: 404, message: 'Promo code not found. Please check and try again.' };
        if (!promo.is_active) throw { status: 400, message: 'This promo code is currently inactive.' };

        const now = new Date();
        if (promo.expires_at) {
          const exp = new Date(String(promo.expires_at).replace(' ', 'T') + (String(promo.expires_at).endsWith('Z') ? '' : 'Z'));
          if (!Number.isNaN(exp.getTime()) && exp.getTime() < now.getTime()) {
            throw { status: 400, message: 'This promo code has expired.' };
          }
        }

        if (Number(promo.used_count) >= Number(promo.max_uses)) {
          throw { status: 400, message: 'This promo code has reached its usage limit.' };
        }

        if (Number(promo.one_time_per_user) === 1) {
          const redeemed = await tx.queryOne<{ id: number }>(
            'SELECT id FROM promo_redemptions WHERE promo_code_id = ? AND user_id = ?',
            [promo.id, userId],
          );
          if (redeemed) {
            throw { status: 400, message: 'You have already claimed this promo code.' };
          }
        }

        const reward = roundMoney(Number(promo.reward_amount));
        const nowStr = toSqlDate(now);

        await tx.execute(
          'UPDATE promo_codes SET used_count = used_count + 1 WHERE id = ? AND used_count < max_uses',
          [promo.id],
        );
        await tx.execute(
          'INSERT INTO promo_redemptions (promo_code_id, user_id, reward_amount, redeemed_at) VALUES (?, ?, ?, ?)',
          [promo.id, userId, reward, nowStr],
        );
        await tx.execute(
          'UPDATE users SET wallet_balance = ROUND(wallet_balance + ?, 2), updated_at = ? WHERE id = ?',
          [reward, nowStr, userId],
        );
        await tx.execute(
          `INSERT INTO transactions (user_id, type, direction, balance_type, amount, meta_json, description, status, created_at)
           VALUES (?, 'promo_reward', 'credit', 'wallet', ?, ?, ?, 'completed', ?)`,
          [
            userId,
            reward,
            JSON.stringify({ code: promo.code, promo_code_id: Number(promo.id) }),
            `Promo code reward: ${promo.code}`,
            nowStr,
          ],
        );

        const fresh = await tx.queryOne<Record<string, any>>(
          'SELECT * FROM users WHERE id = ?',
          [userId],
        );
        return {
          reward_amount: reward,
          code: promo.code,
          wallet_balance: Number(fresh?.wallet_balance || 0),
          message: `Congratulations! Rs ${reward.toLocaleString('en-PK')} has been added to your Wallet Balance.`,
        };
      });

      res.json(result);
    } catch (err: any) {
      if (err?.status) return res.status(err.status).json({ error: err.message });
      res.status(500).json({ error: err.message || 'Could not redeem promo code.' });
    }
  });

  app.get('/api/promo/my-redemptions', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const rows = await getDb().query<Record<string, any>>(
        `SELECT r.id, r.reward_amount, r.redeemed_at, p.code
         FROM promo_redemptions r
         LEFT JOIN promo_codes p ON p.id = r.promo_code_id
         WHERE r.user_id = ?
         ORDER BY r.id DESC`,
        [req.currentUser!.id],
      );
      res.json({ redemptions: rows });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load claimed promo codes.' });
    }
  });

  // =====================================================================
  // ADMIN PANEL ROUTES
  // =====================================================================
  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
    try {
      await processDueEarnings();
      const db = getDb();
      const todayPrefix = toSqlDate().slice(0, 10);

      const totalUsers = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users');
      const depositsAgg = await db.queryOne<{ approved: number; pending: number; pending_cnt: number }>(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'approved' THEN amount ELSE 0 END), 0) AS approved,
           COALESCE(SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END), 0) AS pending,
           SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_cnt
         FROM deposits`,
      );
      const withdrawalsAgg = await db.queryOne<{ approved: number; approved_net: number; pending: number; pending_cnt: number }>(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'approved' THEN requested_amount ELSE 0 END), 0) AS approved,
           COALESCE(SUM(CASE WHEN status = 'approved' THEN net_amount ELSE 0 END), 0) AS approved_net,
           COALESCE(SUM(CASE WHEN status = 'pending' THEN requested_amount ELSE 0 END), 0) AS pending,
           SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_cnt
         FROM withdrawals`,
      );
      const plansAgg = await db.queryOne<{ active_cnt: number; total_investment: number }>(
        `SELECT
           SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_cnt,
           COALESCE(SUM(price), 0) AS total_investment
         FROM user_plans`,
      );
      const earningsAgg = await db.queryOne<{ total: number }>(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE type = 'plan_earning'`,
      );
      const commAgg = await db.queryOne<{ total: number }>(
        `SELECT COALESCE(SUM(commission_amount), 0) AS total FROM referral_commissions`,
      );
      const todayDeps = await db.queryOne<{ total: number }>(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM deposits WHERE status = 'approved' AND created_at LIKE ?`,
        [`${todayPrefix}%`],
      );
      const todayWith = await db.queryOne<{ total: number }>(
        `SELECT COALESCE(SUM(requested_amount), 0) AS total FROM withdrawals WHERE status = 'approved' AND created_at LIKE ?`,
        [`${todayPrefix}%`],
      );

      res.json({
        total_users: Number(totalUsers?.cnt || 0),
        total_deposits_approved: Number(depositsAgg?.approved || 0),
        total_deposits_pending: Number(depositsAgg?.pending || 0),
        pending_deposits_count: Number(depositsAgg?.pending_cnt || 0),
        total_withdrawals_approved: Number(withdrawalsAgg?.approved || 0),
        total_withdrawals_net_paid: Number(withdrawalsAgg?.approved_net || 0),
        total_withdrawals_pending: Number(withdrawalsAgg?.pending || 0),
        pending_withdrawals_count: Number(withdrawalsAgg?.pending_cnt || 0),
        total_active_plans: Number(plansAgg?.active_cnt || 0),
        total_plan_investment: Number(plansAgg?.total_investment || 0),
        total_earnings_paid: Number(earningsAgg?.total || 0),
        total_referral_commission_paid: Number(commAgg?.total || 0),
        today_deposits: Number(todayDeps?.total || 0),
        today_withdrawals: Number(todayWith?.total || 0),
        db_driver: db.driver,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load admin overview.' });
    }
  });

  app.get('/api/admin/pending-counts', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const depRow = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM deposits WHERE status = 'pending'`,
      );
      const withRow = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM withdrawals WHERE status = 'pending'`,
      );
      const waRow = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM whatsapp_rewards WHERE status = 'pending'`,
      );
      const chatRow = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM chat_messages WHERE sender_role = 'user' AND is_read_by_admin = 0`,
      );
      res.json({
        pending_deposits: Number(depRow?.cnt || 0),
        pending_withdrawals: Number(withRow?.cnt || 0),
        pending_whatsapp: Number(waRow?.cnt || 0),
        unread_chats: Number(chatRow?.cnt || 0),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load pending counts.' });
    }
  });

  // Users Management (STRICT 10 PER PAGE PAGINATION)
  app.get('/api/admin/users', requireAuth, requireAdmin, async (req, res) => {
    try {
      const page = Math.max(1, Math.floor(Number(req.query.page || 1)));
      const perPage = 10;
      const offset = (page - 1) * perPage;
      const search = String(req.query.search || '').trim();
      const db = getDb();

      let whereSql = '';
      const params: any[] = [];
      if (search) {
        whereSql = 'WHERE full_name LIKE ? OR mobile LIKE ? OR refer_code LIKE ?';
        const like = `%${search}%`;
        params.push(like, like, like);
      }

      const countRow = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM users ${whereSql}`,
        params,
      );
      const total = Number(countRow?.cnt || 0);
      const totalPages = Math.max(1, Math.ceil(total / perPage));

      const users = await db.query<Record<string, any>>(
        `SELECT id, full_name, mobile, refer_code, referred_by_id, role, is_banned, is_chat_blocked, deposit_balance, wallet_balance,
                avatar_seed, withdraw_method_name, withdraw_account_number, withdraw_account_title, created_at
         FROM users ${whereSql}
         ORDER BY id DESC
         LIMIT 10 OFFSET ?`,
        [...params, offset],
      );

      res.json({
        users: users.map((u) => ({
          ...u,
          id: Number(u.id),
          is_banned: Boolean(Number(u.is_banned || 0)),
          is_chat_blocked: Boolean(Number(u.is_chat_blocked || 0)),
          deposit_balance: Number(u.deposit_balance || 0),
          wallet_balance: Number(u.wallet_balance || 0),
        })),
        pagination: {
          page,
          per_page: perPage,
          total,
          total_pages: totalPages,
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load users.' });
    }
  });

  app.get('/api/admin/users/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const userId = Number(req.params.id);
      const details = await getUserFullDetailsForAdmin(userId);
      if (!details) return res.status(404).json({ error: 'User not found.' });
      res.json(details);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load user details.' });
    }
  });

  app.get('/api/admin/users/by-phone/:phone', requireAuth, requireAdmin, async (req, res) => {
    try {
      const mobile = normalizeMobile(req.params.phone || '');
      if (!mobile) return res.status(400).json({ error: 'Please enter a valid mobile number.' });
      const user = await getDb().queryOne<{ id: number }>(
        'SELECT id FROM users WHERE mobile = ?',
        [mobile],
      );
      if (!user) return res.status(404).json({ error: 'No user found with that mobile number.' });
      const details = await getUserFullDetailsForAdmin(Number(user.id));
      res.json(details);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to find user.' });
    }
  });

  app.post('/api/admin/users/:id/adjust-balance', requireAuth, requireAdmin, async (req, res) => {
    try {
      const userId = Number(req.params.id);
      const balanceType = req.body?.balance_type === 'wallet' ? 'wallet' : 'deposit';
      const direction = req.body?.direction === 'subtract' ? 'subtract' : 'add';
      const amount = roundMoney(Number(req.body?.amount || 0));
      const note = String(req.body?.note || '').trim();

      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ error: 'Please enter a valid amount greater than 0.' });
      }

      const db = getDb();
      const updated = await db.transaction(async (tx) => {
        const user = await tx.queryOne<Record<string, any>>('SELECT * FROM users WHERE id = ?', [userId]);
        if (!user) throw { status: 404, message: 'User not found.' };

        const col = balanceType === 'wallet' ? 'wallet_balance' : 'deposit_balance';
        const nowStr = toSqlDate();

        if (direction === 'subtract') {
          const r = await tx.execute(
            `UPDATE users SET ${col} = ROUND(${col} - ?, 2), updated_at = ? WHERE id = ? AND ${col} >= ?`,
            [amount, nowStr, userId, amount],
          );
          if (r.affectedRows === 0) {
            throw { status: 400, message: `User has insufficient ${balanceType} balance.` };
          }
        } else {
          await tx.execute(
            `UPDATE users SET ${col} = ROUND(${col} + ?, 2), updated_at = ? WHERE id = ?`,
            [amount, nowStr, userId],
          );
        }

        await tx.execute(
          `INSERT INTO transactions (user_id, type, direction, balance_type, amount, meta_json, description, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'completed', ?)`,
          [
            userId,
            balanceType === 'wallet' ? 'admin_wallet_adj' : 'admin_deposit_adj',
            direction === 'add' ? 'credit' : 'debit',
            balanceType,
            amount,
            JSON.stringify({ admin_note: note }),
            note ||
              `Admin ${balanceType === 'wallet' ? 'wallet' : 'deposit'} balance ${direction === 'add' ? 'added' : 'deducted'}`,
            nowStr,
          ],
        );

        const fresh = await tx.queryOne<Record<string, any>>('SELECT * FROM users WHERE id = ?', [userId]);
        return sanitizeUser(fresh);
      });

      res.json({ user: updated, message: 'Balance updated successfully.' });
    } catch (err: any) {
      if (err?.status) return res.status(err.status).json({ error: err.message });
      res.status(500).json({ error: err.message || 'Balance adjustment failed.' });
    }
  });

  app.post('/api/admin/users/:id/ban', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'Invalid user ID.' });
      }
      if (req.realUser?.id === targetId) {
        return res.status(400).json({ error: 'You cannot ban your own administrator account.' });
      }
      const db = getDb();
      const target = await db.queryOne<Record<string, any>>('SELECT id, role, full_name FROM users WHERE id = ?', [targetId]);
      if (!target) return res.status(404).json({ error: 'User not found.' });
      if (target.role === 'admin') {
        return res.status(400).json({ error: 'Administrator accounts cannot be banned.' });
      }
      await db.execute('UPDATE users SET is_banned = 1, updated_at = ? WHERE id = ?', [toSqlDate(), targetId]);
      // Immediately force logout across all devices/sessions
      await db.execute('DELETE FROM sessions WHERE user_id = ? AND admin_actor_id IS NULL', [targetId]);
      chatHub.broadcastChatStatus(targetId, { is_banned: true });
      res.json({ ok: true, is_banned: true, message: `${target.full_name} has been banned and logged out.` });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not ban user.' });
    }
  });

  app.post('/api/admin/users/:id/unban', requireAuth, requireAdmin, async (req, res) => {
    try {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'Invalid user ID.' });
      }
      const db = getDb();
      const target = await db.queryOne<Record<string, any>>('SELECT id, full_name FROM users WHERE id = ?', [targetId]);
      if (!target) return res.status(404).json({ error: 'User not found.' });
      await db.execute('UPDATE users SET is_banned = 0, updated_at = ? WHERE id = ?', [toSqlDate(), targetId]);
      chatHub.broadcastChatStatus(targetId, { is_banned: false });
      res.json({ ok: true, is_banned: false, message: `${target.full_name} has been unbanned.` });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not unban user.' });
    }
  });

  app.post('/api/admin/users/:id/chat-block', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'Invalid user ID.' });
      }
      const db = getDb();
      const target = await db.queryOne<Record<string, any>>(
        'SELECT id, role, full_name FROM users WHERE id = ?',
        [targetId],
      );
      if (!target) return res.status(404).json({ error: 'User not found.' });
      if (target.role === 'admin' || req.realUser?.id === targetId) {
        return res.status(400).json({ error: 'Administrator accounts cannot be chat blocked.' });
      }
      await db.execute('UPDATE users SET is_chat_blocked = 1, updated_at = ? WHERE id = ?', [toSqlDate(), targetId]);
      chatHub.broadcastChatStatus(targetId, { is_chat_blocked: true });
      res.json({ ok: true, is_chat_blocked: true, message: `${target.full_name} has been blocked from live chat.` });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not block user chat.' });
    }
  });

  app.post('/api/admin/users/:id/chat-unblock', requireAuth, requireAdmin, async (req, res) => {
    try {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'Invalid user ID.' });
      }
      const db = getDb();
      const target = await db.queryOne<Record<string, any>>(
        'SELECT id, full_name FROM users WHERE id = ?',
        [targetId],
      );
      if (!target) return res.status(404).json({ error: 'User not found.' });
      await db.execute('UPDATE users SET is_chat_blocked = 0, updated_at = ? WHERE id = ?', [toSqlDate(), targetId]);
      chatHub.broadcastChatStatus(targetId, { is_chat_blocked: false });
      res.json({ ok: true, is_chat_blocked: false, message: `${target.full_name} can now use live chat again.` });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not unblock user chat.' });
    }
  });

  // Login as User (Admin impersonation)
  app.post('/api/admin/login-as/:userId', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const targetId = Number(req.params.userId);
      const db = getDb();
      const target = await db.queryOne<Record<string, any>>(
        'SELECT * FROM users WHERE id = ?',
        [targetId],
      );
      if (!target) return res.status(404).json({ error: 'Target user not found.' });

      await db.execute(
        'UPDATE sessions SET user_id = ?, admin_actor_id = ? WHERE token_hash = ?',
        [targetId, req.realUser!.id, req.authTokenHash],
      );
      res.json({
        user: sanitizeUser(target),
        is_impersonating: targetId !== req.realUser!.id,
        admin_user: req.realUser,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not log in as user.' });
    }
  });

  // Admin Deposits
  app.get('/api/admin/deposits', requireAuth, requireAdmin, async (req, res) => {
    try {
      const status = String(req.query.status || 'all').trim();
      const db = getDb();
      let where = '';
      const params: any[] = [];
      if (status !== 'all' && ['pending', 'approved', 'rejected'].includes(status)) {
        where = 'WHERE d.status = ?';
        params.push(status);
      }
      const rows = await db.query<Record<string, any>>(
        `SELECT d.*, u.full_name, u.mobile, u.refer_code
         FROM deposits d
         LEFT JOIN users u ON u.id = d.user_id
         ${where}
         ORDER BY CASE WHEN d.status = 'pending' THEN 0 ELSE 1 END, d.id DESC
         LIMIT 500`,
        params,
      );
      res.json({ deposits: rows });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load deposits.' });
    }
  });

  app.post('/api/admin/deposits/:id/approve', requireAuth, requireAdmin, async (req, res) => {
    try {
      const depId = Number(req.params.id);
      const db = getDb();
      await db.transaction(async (tx) => {
        const dep = await tx.queryOne<Record<string, any>>(
          'SELECT * FROM deposits WHERE id = ?',
          [depId],
        );
        if (!dep) throw { status: 404, message: 'Deposit request not found.' };
        if (dep.status !== 'pending') {
          throw { status: 400, message: `Deposit is already ${dep.status}.` };
        }

        const nowStr = toSqlDate();
        const amount = roundMoney(Number(dep.amount));

        await tx.execute(
          `UPDATE deposits SET status = 'approved', reviewed_at = ? WHERE id = ?`,
          [nowStr, depId],
        );
        await tx.execute(
          'UPDATE users SET deposit_balance = ROUND(deposit_balance + ?, 2), updated_at = ? WHERE id = ?',
          [amount, nowStr, dep.user_id],
        );
        await tx.execute(
          `INSERT INTO transactions (user_id, type, direction, balance_type, amount, meta_json, description, status, created_at)
           VALUES (?, 'deposit', 'credit', 'deposit', ?, ?, ?, 'completed', ?)`,
          [
            dep.user_id,
            amount,
            JSON.stringify({ deposit_id: depId, method_name: dep.method_name }),
            `Approved deposit via ${dep.method_name}`,
            nowStr,
          ],
        );

        // If this user has ALREADY activated a user plan, release 3-level commission on this approved deposit now.
        await processEligibleReferralCommissions(Number(dep.user_id), tx);
      });
      res.json({ ok: true, message: 'Deposit approved and added to user Deposit Balance.' });
    } catch (err: any) {
      if (err?.status) return res.status(err.status).json({ error: err.message });
      res.status(500).json({ error: err.message || 'Could not approve deposit.' });
    }
  });

  app.post('/api/admin/deposits/:id/reject', requireAuth, requireAdmin, async (req, res) => {
    try {
      const depId = Number(req.params.id);
      const note = String(req.body?.note || '').trim();
      const db = getDb();
      const dep = await db.queryOne<Record<string, any>>('SELECT * FROM deposits WHERE id = ?', [depId]);
      if (!dep) return res.status(404).json({ error: 'Deposit not found.' });
      if (dep.status !== 'pending') return res.status(400).json({ error: `Deposit is already ${dep.status}.` });
      await db.execute(
        `UPDATE deposits SET status = 'rejected', admin_note = ?, reviewed_at = ? WHERE id = ?`,
        [note || null, toSqlDate(), depId],
      );
      res.json({ ok: true, message: 'Deposit marked as rejected.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not reject deposit.' });
    }
  });

  // Admin Withdrawals
  app.get('/api/admin/withdrawals', requireAuth, requireAdmin, async (req, res) => {
    try {
      const status = String(req.query.status || 'all').trim();
      const db = getDb();
      let where = '';
      const params: any[] = [];
      if (status !== 'all' && ['pending', 'approved', 'rejected'].includes(status)) {
        where = 'WHERE w.status = ?';
        params.push(status);
      }
      const rows = await db.query<Record<string, any>>(
        `SELECT w.*, u.full_name, u.mobile, u.refer_code, pm.logo_url AS method_logo_url
         FROM withdrawals w
         LEFT JOIN users u ON u.id = w.user_id
         LEFT JOIN payment_methods pm ON pm.id = w.method_id
         ${where}
         ORDER BY CASE WHEN w.status = 'pending' THEN 0 ELSE 1 END, w.id DESC
         LIMIT 500`,
        params,
      );
      res.json({ withdrawals: rows });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load withdrawals.' });
    }
  });

  app.post('/api/admin/withdrawals/:id/approve', requireAuth, requireAdmin, async (req, res) => {
    try {
      const wId = Number(req.params.id);
      const db = getDb();
      await db.transaction(async (tx) => {
        const w = await tx.queryOne<Record<string, any>>('SELECT * FROM withdrawals WHERE id = ?', [wId]);
        if (!w) throw { status: 404, message: 'Withdrawal not found.' };
        if (w.status !== 'pending') throw { status: 400, message: `Withdrawal is already ${w.status}.` };

        const nowStr = toSqlDate();
        await tx.execute(
          `UPDATE withdrawals SET status = 'approved', reviewed_at = ? WHERE id = ?`,
          [nowStr, wId],
        );
        await tx.execute(
          `UPDATE transactions SET status = 'completed' WHERE user_id = ? AND type = 'withdrawal' AND meta_json LIKE ?`,
          [w.user_id, `%"withdrawal_id":${wId}%`],
        );
      });
      res.json({ ok: true, message: 'Withdrawal marked as approved / paid.' });
    } catch (err: any) {
      if (err?.status) return res.status(err.status).json({ error: err.message });
      res.status(500).json({ error: err.message || 'Could not approve withdrawal.' });
    }
  });

  app.post('/api/admin/withdrawals/:id/reject', requireAuth, requireAdmin, async (req, res) => {
    try {
      const wId = Number(req.params.id);
      const note = String(req.body?.note || '').trim();
      const db = getDb();
      await db.transaction(async (tx) => {
        const w = await tx.queryOne<Record<string, any>>('SELECT * FROM withdrawals WHERE id = ?', [wId]);
        if (!w) throw { status: 404, message: 'Withdrawal not found.' };
        if (w.status !== 'pending') throw { status: 400, message: `Withdrawal is already ${w.status}.` };

        const nowStr = toSqlDate();
        const refundAmount = roundMoney(Number(w.requested_amount));

        await tx.execute(
          `UPDATE withdrawals SET status = 'rejected', admin_note = ?, reviewed_at = ? WHERE id = ?`,
          [note || null, nowStr, wId],
        );
        await tx.execute(
          'UPDATE users SET wallet_balance = ROUND(wallet_balance + ?, 2), updated_at = ? WHERE id = ?',
          [refundAmount, nowStr, w.user_id],
        );
        await tx.execute(
          `UPDATE transactions SET status = 'rejected' WHERE user_id = ? AND type = 'withdrawal' AND meta_json LIKE ?`,
          [w.user_id, `%"withdrawal_id":${wId}%`],
        );
        await tx.execute(
          `INSERT INTO transactions (user_id, type, direction, balance_type, amount, meta_json, description, status, created_at)
           VALUES (?, 'withdrawal_refund', 'credit', 'wallet', ?, ?, ?, 'completed', ?)`,
          [
            w.user_id,
            refundAmount,
            JSON.stringify({ withdrawal_id: wId, admin_note: note }),
            `Withdrawal rejected — refunded to Wallet Balance`,
            nowStr,
          ],
        );
      });
      res.json({ ok: true, message: 'Withdrawal rejected and refunded to user Wallet Balance.' });
    } catch (err: any) {
      if (err?.status) return res.status(err.status).json({ error: err.message });
      res.status(500).json({ error: err.message || 'Could not reject withdrawal.' });
    }
  });

  // Admin Plans CRUD
  app.get('/api/admin/plans', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const plans = await getDb().query<Record<string, any>>('SELECT * FROM plans ORDER BY id DESC');
      res.json({ plans });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load plans.' });
    }
  });

  app.post('/api/admin/plans', requireAuth, requireAdmin, async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      const imageUrl = String(req.body?.image_url || '').trim();
      const price = roundMoney(Number(req.body?.price || 0));
      const dailyEarning = roundMoney(Number(req.body?.daily_earning || 0));
      const durationDays = Math.floor(Number(req.body?.duration_days || 0));
      const firstEarningType = req.body?.first_earning_type === 'instant' ? 'instant' : 'after_24h';
      const isActive = req.body?.is_active === false ? 0 : 1;

      if (!name) return res.status(400).json({ error: 'Plan name is required.' });
      if (price <= 0) return res.status(400).json({ error: 'Plan price must be greater than 0.' });
      if (dailyEarning <= 0) return res.status(400).json({ error: 'Daily earning must be greater than 0.' });
      if (durationDays < 1) return res.status(400).json({ error: 'Duration days must be at least 1.' });

      const totalReturn = roundMoney(dailyEarning * durationDays);
      const result = await getDb().execute(
        `INSERT INTO plans (name, image_url, price, daily_earning, duration_days, total_return, first_earning_type, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          name,
          isSafeImageUrl(imageUrl) ? imageUrl : null,
          price,
          dailyEarning,
          durationDays,
          totalReturn,
          firstEarningType,
          isActive,
          toSqlDate(),
        ],
      );
      res.status(201).json({ id: result.insertId, message: 'Investment plan created.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not create plan.' });
    }
  });

  app.put('/api/admin/plans/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const planId = Number(req.params.id);
      const name = String(req.body?.name || '').trim();
      const imageUrl = String(req.body?.image_url || '').trim();
      const price = roundMoney(Number(req.body?.price || 0));
      const dailyEarning = roundMoney(Number(req.body?.daily_earning || 0));
      const durationDays = Math.floor(Number(req.body?.duration_days || 0));
      const firstEarningType = req.body?.first_earning_type === 'instant' ? 'instant' : 'after_24h';
      const isActive = req.body?.is_active ? 1 : 0;

      if (!name || price <= 0 || dailyEarning <= 0 || durationDays < 1) {
        return res.status(400).json({ error: 'Please fill all plan fields with valid positive values.' });
      }
      const totalReturn = roundMoney(dailyEarning * durationDays);
      await getDb().execute(
        `UPDATE plans
         SET name = ?, image_url = ?, price = ?, daily_earning = ?, duration_days = ?, total_return = ?, first_earning_type = ?, is_active = ?
         WHERE id = ?`,
        [
          name,
          isSafeImageUrl(imageUrl) ? imageUrl : null,
          price,
          dailyEarning,
          durationDays,
          totalReturn,
          firstEarningType,
          isActive,
          planId,
        ],
      );
      res.json({ ok: true, message: 'Plan updated successfully.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not update plan.' });
    }
  });

  app.delete('/api/admin/plans/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      await getDb().execute('DELETE FROM plans WHERE id = ?', [Number(req.params.id)]);
      res.json({ ok: true, message: 'Plan deleted.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not delete plan.' });
    }
  });

  // Admin Team Leader Plan (ZERO upline commission, does NOT require deposit balance)
  app.post('/api/admin/team-leader-plan', requireAuth, requireAdmin, async (req, res) => {
    try {
      const mobile = normalizeMobile(req.body?.mobile || '');
      const planId = Number(req.body?.plan_id || 0);
      if (!mobile || !planId) {
        return res.status(400).json({ error: 'User phone number and plan selection are required.' });
      }

      const db = getDb();
      const result = await db.transaction(async (tx) => {
        const user = await tx.queryOne<Record<string, any>>(
          'SELECT * FROM users WHERE mobile = ?',
          [mobile],
        );
        if (!user) throw { status: 404, message: 'No user found with that phone number.' };

        const plan = await tx.queryOne<Record<string, any>>(
          'SELECT * FROM plans WHERE id = ?',
          [planId],
        );
        if (!plan) throw { status: 404, message: 'Selected plan not found.' };

        const now = new Date();
        const nowStr = toSqlDate(now);
        const dailyEarning = roundMoney(Number(plan.daily_earning));
        const durationDays = Number(plan.duration_days);
        const totalReturn = roundMoney(dailyEarning * durationDays);
        const price = roundMoney(Number(plan.price));
        const isInstant = plan.first_earning_type === 'instant';

        let daysPaid = 0;
        let totalEarned = 0;
        let status = 'active';
        let nextEarningAt: string | null = toSqlDate(new Date(now.getTime() + 24 * 60 * 60 * 1000));
        let completedAt: string | null = null;

        if (isInstant) {
          daysPaid = 1;
          totalEarned = dailyEarning;
          if (durationDays <= 1) {
            status = 'completed';
            nextEarningAt = null;
            completedAt = nowStr;
          }
        }

        const upRes = await tx.execute(
          `INSERT INTO user_plans
            (user_id, plan_id, plan_name, plan_image_url, price, daily_earning, duration_days, total_return, first_earning_type, days_paid, total_earned, activation_source, status, started_at, next_earning_at, completed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'team_leader', ?, ?, ?, ?)`,
          [
            user.id,
            planId,
            plan.name,
            plan.image_url || null,
            price,
            dailyEarning,
            durationDays,
            totalReturn,
            plan.first_earning_type,
            daysPaid,
            totalEarned,
            status,
            nowStr,
            nextEarningAt,
            completedAt,
          ],
        );

        await tx.execute(
          `INSERT INTO transactions (user_id, type, direction, balance_type, amount, meta_json, description, status, created_at)
           VALUES (?, 'team_leader_plan', 'credit', 'deposit', ?, ?, ?, 'completed', ?)`,
          [
            user.id,
            0,
            JSON.stringify({
              user_plan_id: upRes.insertId,
              plan_id: planId,
              plan_name: plan.name,
              plan_price: price,
              source: 'team_leader',
              upline_commission: 0,
            }),
            `Admin-activated Team Leader Plan: ${plan.name} (no upline commission)`,
            nowStr,
          ],
        );

        if (isInstant) {
          await tx.execute(
            'UPDATE users SET wallet_balance = ROUND(wallet_balance + ?, 2), updated_at = ? WHERE id = ?',
            [dailyEarning, nowStr, user.id],
          );
          await tx.execute(
            `INSERT INTO transactions (user_id, type, direction, balance_type, amount, meta_json, description, status, created_at)
             VALUES (?, 'plan_earning', 'credit', 'wallet', ?, ?, ?, 'completed', ?)`,
            [
              user.id,
              dailyEarning,
              JSON.stringify({
                user_plan_id: upRes.insertId,
                plan_name: plan.name,
                day_number: 1,
                duration_days: durationDays,
                instant: true,
                source: 'team_leader',
              }),
              `Instant first earning (1/${durationDays}) — ${plan.name} (Team Leader Plan)`,
              nowStr,
            ],
          );
        }

        // INTENTIONALLY NO call to processEligibleReferralCommissions! Zero upline commission.
        return {
          user_plan_id: upRes.insertId,
          message: `${plan.name} activated for ${user.full_name} via Team Leader Plan. Zero upline commission paid.`,
        };
      });

      res.status(201).json(result);
    } catch (err: any) {
      if (err?.status) return res.status(err.status).json({ error: err.message });
      res.status(500).json({ error: err.message || 'Could not activate Team Leader Plan.' });
    }
  });

  // Admin Promo Codes CRUD
  app.get('/api/admin/promo-codes', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const codes = await getDb().query<Record<string, any>>(
        'SELECT * FROM promo_codes ORDER BY id DESC',
      );
      res.json({ promo_codes: codes });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load promo codes.' });
    }
  });

  app.post('/api/admin/promo-codes', requireAuth, requireAdmin, async (req, res) => {
    try {
      const code = String(req.body?.code || '').trim().toUpperCase();
      const rewardAmount = roundMoney(Number(req.body?.reward_amount || 0));
      const expiresAtRaw = String(req.body?.expires_at || '').trim();
      const maxUses = Math.max(1, Math.floor(Number(req.body?.max_uses || 100)));
      const oneTimePerUser = req.body?.one_time_per_user === false ? 0 : 1;
      const isActive = req.body?.is_active === false ? 0 : 1;

      if (!code || code.length < 3) return res.status(400).json({ error: 'Promo code must be at least 3 characters.' });
      if (rewardAmount <= 0) return res.status(400).json({ error: 'Reward amount must be greater than 0.' });

      let expiresAt: string | null = null;
      if (expiresAtRaw) {
        const d = new Date(expiresAtRaw);
        if (!Number.isNaN(d.getTime())) expiresAt = toSqlDate(d);
      }

      const result = await getDb().execute(
        `INSERT INTO promo_codes (code, reward_amount, expires_at, max_uses, used_count, one_time_per_user, is_active, created_at)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?)`,
        [code, rewardAmount, expiresAt, maxUses, oneTimePerUser, isActive, toSqlDate()],
      );
      res.status(201).json({ id: result.insertId, message: 'Promo code created.' });
    } catch (err: any) {
      if (String(err?.message || '').toLowerCase().includes('unique') || err?.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ error: 'That promo code already exists.' });
      }
      res.status(500).json({ error: err.message || 'Could not create promo code.' });
    }
  });

  app.put('/api/admin/promo-codes/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const code = String(req.body?.code || '').trim().toUpperCase();
      const rewardAmount = roundMoney(Number(req.body?.reward_amount || 0));
      const expiresAtRaw = String(req.body?.expires_at || '').trim();
      const maxUses = Math.max(1, Math.floor(Number(req.body?.max_uses || 100)));
      const oneTimePerUser = req.body?.one_time_per_user ? 1 : 0;
      const isActive = req.body?.is_active ? 1 : 0;

      if (!code || rewardAmount <= 0) return res.status(400).json({ error: 'Invalid promo code details.' });

      let expiresAt: string | null = null;
      if (expiresAtRaw) {
        const d = new Date(expiresAtRaw);
        if (!Number.isNaN(d.getTime())) expiresAt = toSqlDate(d);
      }

      await getDb().execute(
        `UPDATE promo_codes SET code = ?, reward_amount = ?, expires_at = ?, max_uses = ?, one_time_per_user = ?, is_active = ?
         WHERE id = ?`,
        [code, rewardAmount, expiresAt, maxUses, oneTimePerUser, isActive, id],
      );
      res.json({ ok: true, message: 'Promo code updated.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not update promo code.' });
    }
  });

  app.delete('/api/admin/promo-codes/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      await getDb().execute('DELETE FROM promo_codes WHERE id = ?', [Number(req.params.id)]);
      res.json({ ok: true, message: 'Promo code deleted.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not delete promo code.' });
    }
  });

  // Admin Settings & Separate Payment Methods
  app.get('/api/admin/settings', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const settings = await getAllSettings();
      const methods = await getDb().query<Record<string, any>>(
        'SELECT * FROM payment_methods ORDER BY type ASC, id ASC',
      );
      res.json({
        settings,
        deposit_methods: methods.filter((m) => m.type === 'deposit'),
        withdrawal_methods: methods.filter((m) => m.type === 'withdrawal'),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load settings.' });
    }
  });

  app.put('/api/admin/settings', requireAuth, requireAdmin, async (req, res) => {
    try {
      const allowed = [
        'site_name',
        'site_logo_url',
        'imgbb_api_key',
        'quick_amounts',
        'withdrawal_rules',
        'withdrawal_tax_percent',
        'min_withdrawal',
        'referral_l1_percent',
        'referral_l2_percent',
        'referral_l3_percent',
        'support_info',
        'free_reward_amount',
        'whatsapp_channel_url',
        'certificate_1_url',
        'certificate_2_url',
      ];
      for (const key of allowed) {
        if (req.body && key in req.body) {
          const val = String(req.body[key] ?? '').trim();
          if (
            (key === 'site_logo_url' || key === 'certificate_1_url' || key === 'certificate_2_url') &&
            val &&
            !isSafeImageUrl(val)
          ) {
            return res.status(400).json({ error: `Invalid image URL for ${key}.` });
          }
          if (key === 'whatsapp_channel_url') {
            if (!val) {
              await setSetting(key, '');
              continue;
            }
            const normalized = safeExternalUrl(val);
            if (!normalized) {
              return res.status(400).json({ error: 'Please enter a valid WhatsApp Channel URL (e.g. https://whatsapp.com/channel/...).' });
            }
            await setSetting(key, normalized);
            continue;
          }
          if (key === 'free_reward_amount') {
            const num = Number(val);
            if (!Number.isFinite(num) || num < 0) {
              return res.status(400).json({ error: 'Free reward amount must be 0 or greater.' });
            }
            await setSetting(key, String(Math.round(num * 100) / 100));
            continue;
          }
          await setSetting(key, val);
        }
      }
      res.json({ ok: true, message: 'Settings saved successfully.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not save settings.' });
    }
  });

  // =====================================================================
  // WHATSAPP CHANNEL FREE PKR REWARD ROUTES (ONE-TIME PER ACCOUNT)
  // =====================================================================
  app.get('/api/whatsapp-reward/my', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const s = await getAllSettings(db);
      const latest = await db.queryOne<Record<string, any>>(
        `SELECT * FROM whatsapp_rewards WHERE user_id = ? ORDER BY id DESC LIMIT 1`,
        [req.currentUser!.id],
      );
      const approved = await db.queryOne<Record<string, any>>(
        `SELECT * FROM whatsapp_rewards WHERE user_id = ? AND status = 'approved' LIMIT 1`,
        [req.currentUser!.id],
      );
      res.json({
        reward_amount: Math.max(0, Number(s.free_reward_amount || 50)),
        whatsapp_channel_url: safeExternalUrl(s.whatsapp_channel_url),
        claimed: Boolean(approved),
        submission: approved || latest || null,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load reward status.' });
    }
  });

  app.post('/api/whatsapp-reward/submit', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const screenshotUrl = String(req.body?.screenshot_url || '').trim();
      if (!screenshotUrl || !isSafeImageUrl(screenshotUrl)) {
        return res.status(400).json({ error: 'Please upload a valid screenshot image.' });
      }
      const db = getDb();
      const userId = req.currentUser!.id;
      const existing = await db.queryOne<Record<string, any>>(
        `SELECT id, status FROM whatsapp_rewards WHERE user_id = ? AND status IN ('pending', 'approved') LIMIT 1`,
        [userId],
      );
      if (existing) {
        return res.status(400).json({
          error:
            existing.status === 'approved'
              ? 'You have already claimed this one-time reward.'
              : 'Your screenshot is already submitted and waiting for admin approval.',
        });
      }
      const s = await getAllSettings(db);
      const rewardAmount = Math.max(0, roundMoney(Number(s.free_reward_amount || 50)));
      const now = toSqlDate();
      const ins = await db.execute(
        `INSERT INTO whatsapp_rewards (user_id, screenshot_url, reward_amount, status, created_at)
         VALUES (?, ?, ?, 'pending', ?)`,
        [userId, screenshotUrl, rewardAmount, now],
      );
      const created = await db.queryOne<Record<string, any>>(
        'SELECT * FROM whatsapp_rewards WHERE id = ?',
        [ins.insertId],
      );
      res.json({
        ok: true,
        message: 'Screenshot submitted! Waiting for admin approval.',
        submission: created,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not submit screenshot.' });
    }
  });

  app.get('/api/admin/whatsapp-rewards', requireAuth, requireAdmin, async (req, res) => {
    try {
      const status = String(req.query.status || 'pending').toLowerCase();
      const db = getDb();
      let sql = `
        SELECT wr.*, u.full_name, u.mobile, u.refer_code
        FROM whatsapp_rewards wr
        JOIN users u ON u.id = wr.user_id
      `;
      const params: any[] = [];
      if (['pending', 'approved', 'rejected'].includes(status)) {
        sql += ' WHERE wr.status = ?';
        params.push(status);
      }
      sql += ' ORDER BY wr.id DESC LIMIT 200';
      const rows = await db.query<Record<string, any>>(sql, params);
      res.json({ rewards: rows });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load WhatsApp screenshots.' });
    }
  });

  app.post('/api/admin/whatsapp-rewards/:id/approve', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Math.floor(Number(req.params.id));
      if (!Number.isFinite(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid submission ID.' });
      }
      const db = getDb();
      const result = await db.transaction(async (tx) => {
        const row = await tx.queryOne<Record<string, any>>(
          'SELECT * FROM whatsapp_rewards WHERE id = ?',
          [id],
        );
        if (!row) {
          throw Object.assign(new Error('Submission not found.'), { statusCode: 404 });
        }
        if (row.status !== 'pending') {
          throw Object.assign(new Error('This submission has already been reviewed.'), { statusCode: 400 });
        }
        const alreadyApproved = await tx.queryOne<{ id: number }>(
          `SELECT id FROM whatsapp_rewards WHERE user_id = ? AND status = 'approved' LIMIT 1`,
          [row.user_id],
        );
        if (alreadyApproved) {
          throw Object.assign(new Error('This user has already claimed the one-time reward.'), { statusCode: 400 });
        }
        const rewardAmount = roundMoney(Number(row.reward_amount || 0));
        const now = toSqlDate();
        await tx.execute(
          `UPDATE whatsapp_rewards SET status = 'approved', reviewed_at = ?, admin_note = NULL WHERE id = ?`,
          [now, id],
        );
        if (rewardAmount > 0) {
          await tx.execute(
            'UPDATE users SET wallet_balance = wallet_balance + ?, updated_at = ? WHERE id = ?',
            [rewardAmount, now, row.user_id],
          );
          await tx.execute(
            `INSERT INTO transactions (user_id, type, direction, balance_type, amount, description, status, created_at)
             VALUES (?, 'whatsapp_reward', 'credit', 'wallet', ?, ?, 'completed', ?)`,
            [row.user_id, rewardAmount, 'WhatsApp Channel Follow Free PKR Reward', now],
          );
        }
        return { rewardAmount };
      });
      res.json({ ok: true, message: `Approved! Rs ${result.rewardAmount} credited to user wallet.` });
    } catch (err: any) {
      res.status(err.statusCode || 500).json({ error: err.message || 'Approval failed.' });
    }
  });

  app.post('/api/admin/whatsapp-rewards/:id/reject', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Math.floor(Number(req.params.id));
      const note = String(req.body?.admin_note ?? req.body?.note ?? '').trim().slice(0, 240);
      const db = getDb();
      const row = await db.queryOne<Record<string, any>>(
        'SELECT id, status FROM whatsapp_rewards WHERE id = ?',
        [id],
      );
      if (!row) return res.status(404).json({ error: 'Submission not found.' });
      if (row.status !== 'pending') {
        return res.status(400).json({ error: 'Submission already reviewed.' });
      }
      await db.execute(
        `UPDATE whatsapp_rewards SET status = 'rejected', admin_note = ?, reviewed_at = ? WHERE id = ?`,
        [note || null, toSqlDate(), id],
      );
      res.json({ ok: true, message: 'Submission rejected.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Rejection failed.' });
    }
  });

  app.get('/api/admin/payment-methods', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const methods = await getDb().query<Record<string, any>>(
        'SELECT * FROM payment_methods ORDER BY type ASC, id ASC',
      );
      res.json({
        deposit_methods: methods.filter((m) => m.type === 'deposit'),
        withdrawal_methods: methods.filter((m) => m.type === 'withdrawal'),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load payment methods.' });
    }
  });

  app.post('/api/admin/payment-methods', requireAuth, requireAdmin, async (req, res) => {
    try {
      const type = req.body?.type === 'withdrawal' ? 'withdrawal' : 'deposit';
      const name = String(req.body?.name || '').trim();
      const accountNumber = String(req.body?.account_number || '').trim();
      const accountHolderName = String(req.body?.account_holder_name || '').trim();
      const logoUrl = String(req.body?.logo_url || '').trim();
      const isActive = req.body?.is_active === false ? 0 : 1;

      if (!name) return res.status(400).json({ error: 'Method name is required.' });
      if (type === 'deposit' && !accountNumber) {
        return res.status(400).json({ error: 'Deposit method account number is required.' });
      }

      const result = await getDb().execute(
        `INSERT INTO payment_methods (type, name, account_number, account_holder_name, logo_url, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          type,
          name,
          type === 'deposit' ? accountNumber : null,
          type === 'deposit' && accountHolderName ? accountHolderName : null,
          isSafeImageUrl(logoUrl) ? logoUrl : null,
          isActive,
          toSqlDate(),
        ],
      );
      res.status(201).json({ id: result.insertId, message: `${type === 'deposit' ? 'Deposit' : 'Withdrawal'} method added.` });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not add payment method.' });
    }
  });

  app.put('/api/admin/payment-methods/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const name = String(req.body?.name || '').trim();
      const accountNumber = String(req.body?.account_number || '').trim();
      const accountHolderName = String(req.body?.account_holder_name || '').trim();
      const logoUrl = String(req.body?.logo_url || '').trim();
      const isActive = req.body?.is_active ? 1 : 0;

      const existing = await getDb().queryOne<Record<string, any>>(
        'SELECT type FROM payment_methods WHERE id = ?',
        [id],
      );
      if (!existing) return res.status(404).json({ error: 'Payment method not found.' });
      if (!name) return res.status(400).json({ error: 'Method name is required.' });

      await getDb().execute(
        `UPDATE payment_methods
         SET name = ?, account_number = ?, account_holder_name = ?, logo_url = ?, is_active = ?
         WHERE id = ?`,
        [
          name,
          existing.type === 'deposit' ? accountNumber : null,
          existing.type === 'deposit' && accountHolderName ? accountHolderName : null,
          isSafeImageUrl(logoUrl) ? logoUrl : null,
          isActive,
          id,
        ],
      );
      res.json({ ok: true, message: 'Method updated.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not update payment method.' });
    }
  });

  app.delete('/api/admin/payment-methods/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      await getDb().execute('DELETE FROM payment_methods WHERE id = ?', [Number(req.params.id)]);
      res.json({ ok: true, message: 'Method deleted.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not delete payment method.' });
    }
  });

  // =====================================================================
  // LIVE SUPPORT CHAT ROUTES (USER + ADMIN + PHOTOS + REACTIONS + WS)
  // =====================================================================
  const ALLOWED_CHAT_REACTIONS = new Set(['❤️', '👍', '😂', '😮', '🙏', '🔥']);
  const CHAT_UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'chat-uploads');

  const isSafeChatMediaUrl = (url: string | null | undefined): boolean => {
    if (!url) return false;
    const trimmed = url.trim();
    return isSafeImageUrl(trimmed);
  };

  const parseReactionsJson = (raw: unknown): Record<string, number[]> => {
    if (!raw || typeof raw !== 'string') return {};
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      const out: Record<string, number[]> = {};
      for (const [emoji, ids] of Object.entries(parsed)) {
        if (!ALLOWED_CHAT_REACTIONS.has(emoji) || !Array.isArray(ids)) continue;
        const cleanIds = Array.from(
          new Set(ids.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)),
        );
        if (cleanIds.length > 0) {
          out[emoji] = cleanIds;
        }
      }
      return out;
    } catch {
      return {};
    }
  };

  const hydrateChatMessages = async (
    db: ReturnType<typeof getDb>,
    rows: Record<string, any>[],
  ): Promise<ChatMessageDto[]> => {
    const replyIds = Array.from(
      new Set(
        rows
          .map((r) => (r.reply_to_id ? Number(r.reply_to_id) : 0))
          .filter((n) => Number.isInteger(n) && n > 0),
      ),
    );
    const replyMap = new Map<
      number,
      { id: number; sender_role: 'user' | 'admin'; message: string; image_url: string | null }
    >();
    if (replyIds.length > 0) {
      const ph = replyIds.map(() => '?').join(',');
      const parentRows = await db.query<Record<string, any>>(
        `SELECT id, sender_role, message, image_url FROM chat_messages WHERE id IN (${ph})`,
        replyIds,
      );
      for (const pr of parentRows) {
        replyMap.set(Number(pr.id), {
          id: Number(pr.id),
          sender_role: pr.sender_role === 'admin' ? 'admin' : 'user',
          message: String(pr.message || ''),
          image_url: pr.image_url ? String(pr.image_url) : null,
        });
      }
    }

    const replyStatusIds = Array.from(
      new Set(
        rows
          .map((r) => (r.reply_status_id ? Number(r.reply_status_id) : 0))
          .filter((n) => Number.isInteger(n) && n > 0),
      ),
    );
    const replyStatusMap = new Map<
      number,
      {
        id: number;
        media_type: 'image' | 'text';
        image_url: string | null;
        caption: string;
        bg_color: string | null;
      }
    >();
    if (replyStatusIds.length > 0) {
      const phS = replyStatusIds.map(() => '?').join(',');
      const statusRows = await db.query<Record<string, any>>(
        `SELECT id, media_type, image_url, caption, bg_color FROM chat_statuses WHERE id IN (${phS})`,
        replyStatusIds,
      );
      for (const sr of statusRows) {
        replyStatusMap.set(Number(sr.id), {
          id: Number(sr.id),
          media_type: sr.media_type === 'text' ? 'text' : 'image',
          image_url: sr.image_url ? String(sr.image_url) : null,
          caption: String(sr.caption || ''),
          bg_color: sr.bg_color ? String(sr.bg_color) : null,
        });
      }
    }

    return rows.map((r) => {
      const replyId = r.reply_to_id ? Number(r.reply_to_id) : null;
      const replyStatusId = r.reply_status_id ? Number(r.reply_status_id) : null;
      return {
        id: Number(r.id),
        conversation_user_id: Number(r.conversation_user_id),
        sender_id: Number(r.sender_id),
        sender_role: r.sender_role === 'admin' ? 'admin' : 'user',
        message: String(r.message || ''),
        image_url: r.image_url ? String(r.image_url) : null,
        reactions: parseReactionsJson(r.reactions_json),
        reply_to_id: replyId,
        reply_to: replyId ? replyMap.get(replyId) || null : null,
        reply_status_id: replyStatusId,
        reply_status: replyStatusId ? replyStatusMap.get(replyStatusId) || null : null,
        is_read_by_admin: Boolean(Number(r.is_read_by_admin || 0)),
        is_read_by_user: Boolean(Number(r.is_read_by_user || 0)),
        created_at: String(r.created_at || ''),
      };
    });
  };

  app.get('/api/chat/media/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      return res.status(400).json({ error: 'Invalid media filename.' });
    }
    const fullPath = path.resolve(CHAT_UPLOADS_DIR, filename);
    if (!fullPath.startsWith(CHAT_UPLOADS_DIR + path.sep) || !fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Photo not found.' });
    }
    const ext = path.extname(filename).toLowerCase();
    const mime =
      ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : ext === '.gif'
            ? 'image/gif'
            : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.sendFile(fullPath);
  });

  app.post(
    '/api/chat/upload-photo',
    requireAuth,
    (req, res, next) => {
      upload.single('image')(req, res, (err: any) => {
        if (err) return res.status(400).json({ error: err.message || 'Invalid image upload.' });
        next();
      });
    },
    async (req: AuthedRequest, res) => {
      try {
        const isAdminActor = req.realUser?.role === 'admin' && !req.adminActorId;
        if (!isAdminActor && req.currentUser?.is_chat_blocked) {
          return res.status(403).json({
            error: 'Your live chat access has been blocked by the administrator.',
            chat_blocked: true,
          });
        }
        if (!req.file) {
          return res.status(400).json({ error: 'Please select a photo to upload.' });
        }

        const result = await uploadBase64ToImgBB(req.file.buffer.toString('base64'));
        if (!result.ok) {
          return res.status(result.status).json({ error: result.error });
        }

        return res.json({ url: result.url, display_url: result.display_url });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Could not upload photo to ImgBB.' });
      }
    },
  );

  app.get('/api/chat/unread-count', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const userId = req.currentUser!.id;
      const nowStr = toSqlDate();
      const u = await db.queryOne<{ is_chat_blocked: number }>('SELECT is_chat_blocked FROM users WHERE id = ?', [userId]);
      const cnt = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM chat_messages WHERE conversation_user_id = ? AND sender_role = 'admin' AND is_read_by_user = 0`,
        [userId],
      );
      const unseenSt = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt
         FROM chat_statuses s
         LEFT JOIN chat_status_views v ON v.status_id = s.id AND v.user_id = ?
         WHERE s.expires_at > ? AND v.id IS NULL`,
        [userId, nowStr],
      );
      res.json({
        unread_count: Number(cnt?.cnt || 0),
        unseen_statuses: Number(unseenSt?.cnt || 0),
        is_chat_blocked: Boolean(Number(u?.is_chat_blocked || 0)),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to check chat status.' });
    }
  });

  app.get('/api/chat/messages', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const userId = req.currentUser!.id;
      const u = await db.queryOne<{ is_chat_blocked: number }>('SELECT is_chat_blocked FROM users WHERE id = ?', [userId]);
      const upd = await db.execute(
        `UPDATE chat_messages SET is_read_by_user = 1 WHERE conversation_user_id = ? AND sender_role = 'admin' AND is_read_by_user = 0`,
        [userId],
      );
      if (upd.affectedRows > 0) {
        chatHub.broadcastChatRead({ conversation_user_id: userId, reader_role: 'user' });
      }
      const rows = await db.query<Record<string, any>>(
        `SELECT * FROM chat_messages WHERE conversation_user_id = ? ORDER BY id DESC LIMIT 150`,
        [userId],
      );
      const messages = await hydrateChatMessages(db, rows.reverse());
      res.json({
        messages,
        is_chat_blocked: Boolean(Number(u?.is_chat_blocked || 0)),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load live chat messages.' });
    }
  });

  app.post('/api/chat/mark-read', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const userId = req.currentUser!.id;
      const upd = await db.execute(
        `UPDATE chat_messages SET is_read_by_user = 1 WHERE conversation_user_id = ? AND sender_role = 'admin' AND is_read_by_user = 0`,
        [userId],
      );
      if (upd.affectedRows > 0) {
        chatHub.broadcastChatRead({ conversation_user_id: userId, reader_role: 'user' });
      }
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to mark chat read.' });
    }
  });

  app.post('/api/chat/messages', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const userId = req.currentUser!.id;
      const fresh = await db.queryOne<Record<string, any>>(
        'SELECT id, is_banned, is_chat_blocked FROM users WHERE id = ?',
        [userId],
      );
      if (!fresh) return res.status(404).json({ error: 'Account not found.' });
      if (Boolean(Number(fresh.is_chat_blocked || 0))) {
        return res.status(403).json({
          error: 'Your live chat access has been blocked by the administrator.',
          chat_blocked: true,
        });
      }

      const text = String(req.body?.message || '').trim();
      const rawImageUrl = String(req.body?.image_url || '').trim();
      if (rawImageUrl && !isSafeChatMediaUrl(rawImageUrl)) {
        return res.status(400).json({ error: 'Invalid photo URL.' });
      }
      if (!text && !rawImageUrl) {
        return res.status(400).json({ error: 'Please write a message or attach a photo.' });
      }
      if (text.length > 1500) {
        return res.status(400).json({ error: 'Message is too long (maximum 1500 characters).' });
      }

      let replyToId: number | null = null;
      const rawReplyId = Number(req.body?.reply_to_id || 0);
      if (Number.isInteger(rawReplyId) && rawReplyId > 0) {
        const parent = await db.queryOne<{ id: number }>(
          'SELECT id FROM chat_messages WHERE id = ? AND conversation_user_id = ?',
          [rawReplyId, userId],
        );
        if (parent) replyToId = parent.id;
      }

      let replyStatusId: number | null = null;
      const rawReplyStatusId = Number(req.body?.reply_status_id || 0);
      if (Number.isInteger(rawReplyStatusId) && rawReplyStatusId > 0) {
        const stRow = await db.queryOne<{ id: number }>(
          'SELECT id FROM chat_statuses WHERE id = ?',
          [rawReplyStatusId],
        );
        if (stRow) replyStatusId = stRow.id;
      }

      const nowStr = toSqlDate();
      const ins = await db.execute(
        `INSERT INTO chat_messages (conversation_user_id, sender_id, sender_role, message, image_url, reactions_json, reply_to_id, reply_status_id, is_read_by_admin, is_read_by_user, created_at)
         VALUES (?, ?, 'user', ?, ?, NULL, ?, ?, 0, 1, ?)`,
        [userId, userId, text, rawImageUrl || null, replyToId, replyStatusId, nowStr],
      );
      const row = await db.queryOne<Record<string, any>>('SELECT * FROM chat_messages WHERE id = ?', [ins.insertId]);
      const [dto] = await hydrateChatMessages(db, [row!]);
      chatHub.broadcastChatMessage(dto);
      chatHub.broadcastAdminThreadsDirty();
      res.status(201).json({ message: dto });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not send message.' });
    }
  });

  app.post('/api/chat/messages/:id/react', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const msgId = Number(req.params.id);
      if (!Number.isInteger(msgId) || msgId <= 0) {
        return res.status(400).json({ error: 'Invalid message ID.' });
      }
      const emoji = String(req.body?.emoji || '').trim();
      if (!ALLOWED_CHAT_REACTIONS.has(emoji)) {
        return res.status(400).json({ error: 'Unsupported reaction emoji.' });
      }

      const db = getDb();
      const msg = await db.queryOne<Record<string, any>>(
        'SELECT id, conversation_user_id, reactions_json FROM chat_messages WHERE id = ?',
        [msgId],
      );
      if (!msg) return res.status(404).json({ error: 'Message not found.' });

      const isAdminActor = req.realUser?.role === 'admin' && !req.adminActorId;
      if (!isAdminActor && Number(msg.conversation_user_id) !== req.currentUser!.id) {
        return res.status(403).json({ error: 'You cannot react to this message.' });
      }
      if (!isAdminActor && req.currentUser?.is_chat_blocked) {
        return res.status(403).json({
          error: 'Your live chat access has been blocked by the administrator.',
          chat_blocked: true,
        });
      }

      const actorId = isAdminActor ? req.realUser!.id : req.currentUser!.id;
      const reactions = parseReactionsJson(msg.reactions_json);
      const currentList = reactions[emoji] || [];
      if (currentList.includes(actorId)) {
        const nextList = currentList.filter((id) => id !== actorId);
        if (nextList.length > 0) {
          reactions[emoji] = nextList;
        } else {
          delete reactions[emoji];
        }
      } else {
        reactions[emoji] = [...currentList, actorId];
      }

      const jsonStr = Object.keys(reactions).length > 0 ? JSON.stringify(reactions) : null;
      await db.execute('UPDATE chat_messages SET reactions_json = ? WHERE id = ?', [jsonStr, msgId]);

      chatHub.broadcastChatReaction({
        messageId: msgId,
        conversation_user_id: Number(msg.conversation_user_id),
        reactions,
      });

      res.json({ reactions });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not update reaction.' });
    }
  });

  // ADMIN STATUSES (USER VIEW + LIKE + REPLY + ADMIN MANAGE)
  app.get('/api/chat/statuses', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const userId = req.currentUser!.id;
      const nowStr = toSqlDate();
      const rows = await db.query<Record<string, any>>(
        `SELECT s.*,
           MAX(CASE WHEN v.user_id = ? THEN 1 ELSE 0 END) AS viewed_flag,
           MAX(CASE WHEN l.user_id = ? THEN 1 ELSE 0 END) AS liked_flag,
           COUNT(DISTINCT l.id) AS likes_count
         FROM chat_statuses s
         LEFT JOIN chat_status_views v ON v.status_id = s.id AND v.user_id = ?
         LEFT JOIN chat_status_likes l ON l.status_id = s.id
         WHERE s.expires_at > ?
         GROUP BY s.id
         ORDER BY s.id ASC`,
        [userId, userId, userId, nowStr],
      );
      const statuses = rows.map((r) => ({
        id: Number(r.id),
        admin_id: Number(r.admin_id),
        media_type: r.media_type === 'text' ? 'text' : 'image',
        image_url: r.image_url ? String(r.image_url) : null,
        caption: String(r.caption || ''),
        bg_color: r.bg_color ? String(r.bg_color) : null,
        created_at: String(r.created_at || ''),
        expires_at: String(r.expires_at || ''),
        viewed_by_me: Boolean(Number(r.viewed_flag || 0)),
        liked_by_me: Boolean(Number(r.liked_flag || 0)),
        likes_count: Number(r.likes_count || 0),
      }));
      const unseen_count = statuses.filter((s) => !s.viewed_by_me).length;
      res.json({ statuses, unseen_count });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load statuses.' });
    }
  });

  app.post('/api/chat/statuses/:id/view', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const statusId = Number(req.params.id);
      if (!Number.isInteger(statusId) || statusId <= 0) {
        return res.status(400).json({ error: 'Invalid status ID.' });
      }
      const db = getDb();
      const userId = req.currentUser!.id;
      const existing = await db.queryOne<{ id: number }>(
        'SELECT id FROM chat_status_views WHERE status_id = ? AND user_id = ?',
        [statusId, userId],
      );
      if (!existing) {
        try {
          await db.execute(
            'INSERT INTO chat_status_views (status_id, user_id, viewed_at) VALUES (?, ?, ?)',
            [statusId, userId, toSqlDate()],
          );
        } catch {
          // ignore concurrent duplicate view insert
        }
      }
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not record status view.' });
    }
  });

  app.post('/api/chat/statuses/:id/like', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const statusId = Number(req.params.id);
      if (!Number.isInteger(statusId) || statusId <= 0) {
        return res.status(400).json({ error: 'Invalid status ID.' });
      }
      const db = getDb();
      const userId = req.currentUser!.id;
      const statusRow = await db.queryOne<{ id: number }>(
        'SELECT id FROM chat_statuses WHERE id = ?',
        [statusId],
      );
      if (!statusRow) return res.status(404).json({ error: 'Status not found.' });

      const existing = await db.queryOne<{ id: number }>(
        'SELECT id FROM chat_status_likes WHERE status_id = ? AND user_id = ?',
        [statusId, userId],
      );
      let liked = false;
      if (existing) {
        await db.execute('DELETE FROM chat_status_likes WHERE status_id = ? AND user_id = ?', [
          statusId,
          userId,
        ]);
        liked = false;
      } else {
        try {
          await db.execute(
            'INSERT INTO chat_status_likes (status_id, user_id, liked_at) VALUES (?, ?, ?)',
            [statusId, userId, toSqlDate()],
          );
        } catch {
          // ignore duplicate race
        }
        liked = true;
      }

      const cntRow = await db.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM chat_status_likes WHERE status_id = ?',
        [statusId],
      );
      chatHub.broadcastStatusesUpdated();
      res.json({ liked, likes_count: Number(cntRow?.cnt || 0) });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not update status like.' });
    }
  });

  app.get('/api/admin/chat/statuses', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const nowStr = toSqlDate();
      const rows = await db.query<Record<string, any>>(
        `SELECT s.*,
           COUNT(DISTINCT v.id) AS views_count,
           COUNT(DISTINCT l.id) AS likes_count
         FROM chat_statuses s
         LEFT JOIN chat_status_views v ON v.status_id = s.id
         LEFT JOIN chat_status_likes l ON l.status_id = s.id
         WHERE s.expires_at > ?
         GROUP BY s.id
         ORDER BY s.id DESC
         LIMIT 50`,
        [nowStr],
      );
      res.json({
        statuses: rows.map((r) => ({
          id: Number(r.id),
          admin_id: Number(r.admin_id),
          media_type: r.media_type === 'text' ? 'text' : 'image',
          image_url: r.image_url ? String(r.image_url) : null,
          caption: String(r.caption || ''),
          bg_color: r.bg_color ? String(r.bg_color) : null,
          created_at: String(r.created_at || ''),
          expires_at: String(r.expires_at || ''),
          views_count: Number(r.views_count || 0),
          likes_count: Number(r.likes_count || 0),
        })),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load admin statuses.' });
    }
  });

  app.post('/api/admin/chat/statuses', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const mediaType = req.body?.media_type === 'text' ? 'text' : 'image';
      const imageUrl = String(req.body?.image_url || '').trim();
      const caption = String(req.body?.caption || '').trim();
      const bgColor = String(req.body?.bg_color || '').trim().slice(0, 50) || '#075E54';
      const durationHours = Math.min(168, Math.max(1, Number(req.body?.duration_hours || 24)));

      if (mediaType === 'image') {
        if (!imageUrl || !isSafeChatMediaUrl(imageUrl)) {
          return res.status(400).json({ error: 'Please upload a valid photo for the status.' });
        }
      } else if (!caption) {
        return res.status(400).json({ error: 'Please enter text for your status.' });
      }
      if (caption.length > 700) {
        return res.status(400).json({ error: 'Status text is too long (maximum 700 characters).' });
      }

      const now = new Date();
      const expires = new Date(now.getTime() + durationHours * 60 * 60 * 1000);
      const ins = await db.execute(
        `INSERT INTO chat_statuses (admin_id, media_type, image_url, caption, bg_color, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          req.realUser!.id,
          mediaType,
          mediaType === 'image' ? imageUrl : null,
          caption,
          bgColor,
          toSqlDate(now),
          toSqlDate(expires),
        ],
      );
      const row = await db.queryOne<Record<string, any>>('SELECT * FROM chat_statuses WHERE id = ?', [ins.insertId]);
      chatHub.broadcastStatusesUpdated();
      res.status(201).json({
        status: {
          id: Number(row!.id),
          admin_id: Number(row!.admin_id),
          media_type: row!.media_type === 'text' ? 'text' : 'image',
          image_url: row!.image_url ? String(row!.image_url) : null,
          caption: String(row!.caption || ''),
          bg_color: row!.bg_color ? String(row!.bg_color) : null,
          created_at: String(row!.created_at || ''),
          expires_at: String(row!.expires_at || ''),
          views_count: 0,
          likes_count: 0,
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not post status.' });
    }
  });

  app.get('/api/admin/chat/statuses/:id/views', requireAuth, requireAdmin, async (req, res) => {
    try {
      const statusId = Number(req.params.id);
      if (!Number.isInteger(statusId) || statusId <= 0) {
        return res.status(400).json({ error: 'Invalid status ID.' });
      }
      const db = getDb();
      const viewers = await db.query<Record<string, any>>(
        `SELECT u.id AS user_id, u.full_name, u.mobile, u.avatar_seed, v.viewed_at
         FROM chat_status_views v
         INNER JOIN users u ON u.id = v.user_id
         WHERE v.status_id = ?
         ORDER BY v.id DESC
         LIMIT 200`,
        [statusId],
      );
      const likers = await db.query<Record<string, any>>(
        `SELECT u.id AS user_id, u.full_name, u.mobile, u.avatar_seed, l.liked_at
         FROM chat_status_likes l
         INNER JOIN users u ON u.id = l.user_id
         WHERE l.status_id = ?
         ORDER BY l.id DESC
         LIMIT 200`,
        [statusId],
      );
      res.json({
        viewers: viewers.map((r) => ({
          user_id: Number(r.user_id),
          full_name: String(r.full_name || ''),
          mobile: String(r.mobile || ''),
          avatar_seed: String(r.avatar_seed || r.user_id),
          viewed_at: String(r.viewed_at || ''),
        })),
        likers: likers.map((r) => ({
          user_id: Number(r.user_id),
          full_name: String(r.full_name || ''),
          mobile: String(r.mobile || ''),
          avatar_seed: String(r.avatar_seed || r.user_id),
          liked_at: String(r.liked_at || ''),
        })),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load status insights.' });
    }
  });

  app.delete('/api/admin/chat/statuses/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const statusId = Number(req.params.id);
      if (!Number.isInteger(statusId) || statusId <= 0) {
        return res.status(400).json({ error: 'Invalid status ID.' });
      }
      const db = getDb();
      await db.execute('DELETE FROM chat_status_views WHERE status_id = ?', [statusId]);
      await db.execute('DELETE FROM chat_status_likes WHERE status_id = ?', [statusId]);
      await db.execute('DELETE FROM chat_statuses WHERE id = ?', [statusId]);
      chatHub.broadcastStatusesUpdated();
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to delete status.' });
    }
  });

  app.get('/api/admin/chat/threads', requireAuth, requireAdmin, async (req, res) => {
    try {
      const db = getDb();
      const search = String(req.query.search || '').trim();
      let whereSql = `WHERE role != 'admin'`;
      const params: any[] = [];
      if (search) {
        whereSql += ' AND (full_name LIKE ? OR mobile LIKE ? OR refer_code LIKE ?)';
        const like = `%${search}%`;
        params.push(like, like, like);
      }

      const users = await db.query<Record<string, any>>(
        `SELECT id, full_name, mobile, refer_code, avatar_seed, role, is_banned, is_chat_blocked
         FROM users ${whereSql}
         ORDER BY id DESC
         LIMIT 250`,
        params,
      );

      const chatStats = await db.query<Record<string, any>>(
        `SELECT
           conversation_user_id,
           MAX(id) AS last_id,
           SUM(CASE WHEN sender_role = 'user' AND is_read_by_admin = 0 THEN 1 ELSE 0 END) AS unread_count
         FROM chat_messages
         GROUP BY conversation_user_id`,
      );

      const lastIds = chatStats.map((s) => Number(s.last_id)).filter((n) => n > 0);
      const lastMsgMap = new Map<number, Record<string, any>>();
      if (lastIds.length > 0) {
        const placeholders = lastIds.map(() => '?').join(',');
        const lastMsgs = await db.query<Record<string, any>>(
          `SELECT id, conversation_user_id, sender_role, message, image_url, is_read_by_admin, is_read_by_user, created_at
           FROM chat_messages WHERE id IN (${placeholders})`,
          lastIds,
        );
        for (const m of lastMsgs) {
          lastMsgMap.set(Number(m.conversation_user_id), m);
        }
      }

      const statsMap = new Map<number, { unread_count: number }>();
      for (const s of chatStats) {
        statsMap.set(Number(s.conversation_user_id), {
          unread_count: Number(s.unread_count || 0),
        });
      }

      const threads = users.map((u) => {
        const uid = Number(u.id);
        const st = statsMap.get(uid);
        const last = lastMsgMap.get(uid);
        const previewText = last
          ? String(last.message || '').trim() || (last.image_url ? '📷 Photo' : '')
          : null;
        const lastSenderRole = last ? (last.sender_role === 'admin' ? 'admin' : 'user') : null;
        const lastIsRead = last
          ? lastSenderRole === 'admin'
            ? Boolean(Number(last.is_read_by_user || 0))
            : Boolean(Number(last.is_read_by_admin || 0))
          : false;
        return {
          user_id: uid,
          full_name: String(u.full_name || ''),
          mobile: String(u.mobile || ''),
          refer_code: String(u.refer_code || ''),
          avatar_seed: String(u.avatar_seed || uid),
          role: u.role === 'admin' ? 'admin' : 'user',
          is_banned: Boolean(Number(u.is_banned || 0)),
          is_chat_blocked: Boolean(Number(u.is_chat_blocked || 0)),
          online: chatHub.isUserOnline(uid),
          unread_count: st?.unread_count || 0,
          last_message_id: last ? Number(last.id) : null,
          last_message: previewText,
          last_sender_role: lastSenderRole,
          last_is_read: lastIsRead,
          last_message_at: last ? String(last.created_at || '') : null,
        };
      });

      // Every new chat / newest message jumps straight to the top (#1), WhatsApp-style
      threads.sort((a, b) => {
        const aId = a.last_message_id || 0;
        const bId = b.last_message_id || 0;
        if (bId !== aId) return bId - aId;
        if (b.unread_count !== a.unread_count) return b.unread_count - a.unread_count;
        return Number(b.online) - Number(a.online) || b.user_id - a.user_id;
      });

      res.json({ threads });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load live chat threads.' });
    }
  });

  app.get('/api/admin/chat/threads/:userId', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const targetId = Number(req.params.userId);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'Invalid user ID.' });
      }
      const db = getDb();
      const target = await db.queryOne<Record<string, any>>('SELECT * FROM users WHERE id = ?', [targetId]);
      if (!target) return res.status(404).json({ error: 'User not found.' });

      const upd = await db.execute(
        `UPDATE chat_messages SET is_read_by_admin = 1 WHERE conversation_user_id = ? AND sender_role = 'user' AND is_read_by_admin = 0`,
        [targetId],
      );
      if (upd.affectedRows > 0) {
        chatHub.broadcastChatRead({ conversation_user_id: targetId, reader_role: 'admin' });
      }
      const rows = await db.query<Record<string, any>>(
        `SELECT * FROM chat_messages WHERE conversation_user_id = ? ORDER BY id DESC LIMIT 200`,
        [targetId],
      );
      const messages = await hydrateChatMessages(db, rows.reverse());
      chatHub.broadcastAdminThreadsDirty();

      res.json({
        admin_id: req.realUser!.id,
        user: sanitizeUser(target),
        online: chatHub.isUserOnline(targetId),
        messages,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load chat conversation.' });
    }
  });

  app.post('/api/admin/chat/threads/:userId/mark-read', requireAuth, requireAdmin, async (req, res) => {
    try {
      const targetId = Number(req.params.userId);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'Invalid user ID.' });
      }
      const db = getDb();
      const upd = await db.execute(
        `UPDATE chat_messages SET is_read_by_admin = 1 WHERE conversation_user_id = ? AND sender_role = 'user' AND is_read_by_admin = 0`,
        [targetId],
      );
      if (upd.affectedRows > 0) {
        chatHub.broadcastChatRead({ conversation_user_id: targetId, reader_role: 'admin' });
        chatHub.broadcastAdminThreadsDirty();
      }
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to mark thread read.' });
    }
  });

  app.post('/api/admin/chat/threads/:userId/reply', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const targetId = Number(req.params.userId);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'Invalid user ID.' });
      }
      const db = getDb();
      const target = await db.queryOne<Record<string, any>>('SELECT id FROM users WHERE id = ?', [targetId]);
      if (!target) return res.status(404).json({ error: 'User not found.' });

      const text = String(req.body?.message || '').trim();
      const rawImageUrl = String(req.body?.image_url || '').trim();
      if (rawImageUrl && !isSafeChatMediaUrl(rawImageUrl)) {
        return res.status(400).json({ error: 'Invalid photo URL.' });
      }
      if (!text && !rawImageUrl) {
        return res.status(400).json({ error: 'Please write a message or attach a photo.' });
      }
      if (text.length > 1500) {
        return res.status(400).json({ error: 'Message is too long (maximum 1500 characters).' });
      }

      let replyToId: number | null = null;
      const rawReplyId = Number(req.body?.reply_to_id || 0);
      if (Number.isInteger(rawReplyId) && rawReplyId > 0) {
        const parent = await db.queryOne<{ id: number }>(
          'SELECT id FROM chat_messages WHERE id = ? AND conversation_user_id = ?',
          [rawReplyId, targetId],
        );
        if (parent) replyToId = parent.id;
      }

      let replyStatusId: number | null = null;
      const rawReplyStatusId = Number(req.body?.reply_status_id || 0);
      if (Number.isInteger(rawReplyStatusId) && rawReplyStatusId > 0) {
        const stRow = await db.queryOne<{ id: number }>(
          'SELECT id FROM chat_statuses WHERE id = ?',
          [rawReplyStatusId],
        );
        if (stRow) replyStatusId = stRow.id;
      }

      const nowStr = toSqlDate();
      const upd = await db.execute(
        `UPDATE chat_messages SET is_read_by_admin = 1 WHERE conversation_user_id = ? AND sender_role = 'user' AND is_read_by_admin = 0`,
        [targetId],
      );
      if (upd.affectedRows > 0) {
        chatHub.broadcastChatRead({ conversation_user_id: targetId, reader_role: 'admin' });
      }
      const ins = await db.execute(
        `INSERT INTO chat_messages (conversation_user_id, sender_id, sender_role, message, image_url, reactions_json, reply_to_id, reply_status_id, is_read_by_admin, is_read_by_user, created_at)
         VALUES (?, ?, 'admin', ?, ?, NULL, ?, ?, 1, 0, ?)`,
        [targetId, req.realUser!.id, text, rawImageUrl || null, replyToId, replyStatusId, nowStr],
      );
      const row = await db.queryOne<Record<string, any>>('SELECT * FROM chat_messages WHERE id = ?', [ins.insertId]);
      const [dto] = await hydrateChatMessages(db, [row!]);
      chatHub.broadcastChatMessage(dto);
      chatHub.broadcastAdminThreadsDirty();
      res.status(201).json({ message: dto });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not send reply.' });
    }
  });

  // =====================================================================
  // GRAND 3D LUCKY DRAW ROUTES (USER + ADMIN)
  // =====================================================================
  const ensureLuckyDrawConfig = async (db: ReturnType<typeof getDb>) => {
    const existing = await db.queryOne<Record<string, any>>(
      'SELECT * FROM lucky_draw_config WHERE id = 1',
    );
    if (existing) return existing;
    const now = new Date();
    const endsAt = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);
    const nowStr = toSqlDate(now);
    const endsStr = toSqlDate(endsAt);
    try {
      await db.execute(
        `INSERT INTO lucky_draw_config
         (id, title, ticket_price, draw_ends_at, status, winner_1_prize, winner_2_prize, winner_3_prize, updated_at)
         VALUES (1, ?, 100, ?, 'active', ?, ?, ?, ?)`,
        [
          'Grand 3D Lucky Draw',
          endsStr,
          '24K Gold Collection / Pro Laptop',
          'Flagship 5G Smartphone',
          'Smart Inverter Washing Machine',
          nowStr,
        ],
      );
    } catch {
      // race-safe if inserted concurrently
    }
    return (await db.queryOne<Record<string, any>>('SELECT * FROM lucky_draw_config WHERE id = 1'))!;
  };

  const formatLuckyDrawConfig = (row: Record<string, any>) => ({
    id: Number(row.id || 1),
    title: String(row.title || 'Grand 3D Lucky Draw'),
    ticket_price: roundMoney(Number(row.ticket_price || 100)),
    draw_ends_at: String(row.draw_ends_at),
    status: row.status === 'announced' ? 'announced' : 'active',
    updated_at: String(row.updated_at || row.draw_ends_at),
    winners: [
      {
        rank: 1 as const,
        name: String(row.winner_1_name || '').trim(),
        ticket_code: String(row.winner_1_ticket || '').trim(),
        prize: String(row.winner_1_prize || '24K Gold Collection / Pro Laptop').trim(),
      },
      {
        rank: 2 as const,
        name: String(row.winner_2_name || '').trim(),
        ticket_code: String(row.winner_2_ticket || '').trim(),
        prize: String(row.winner_2_prize || 'Flagship 5G Smartphone').trim(),
      },
      {
        rank: 3 as const,
        name: String(row.winner_3_name || '').trim(),
        ticket_code: String(row.winner_3_ticket || '').trim(),
        prize: String(row.winner_3_prize || 'Smart Inverter Washing Machine').trim(),
      },
    ],
  });

  const generateLuckyTicketCode = (): string => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.randomBytes(6);
    let suffix = '';
    for (let i = 0; i < 6; i++) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
    return `LD-${suffix}`;
  };

  app.get('/api/lucky-draw', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const userId = req.currentUser!.id;
      const cfgRow = await ensureLuckyDrawConfig(db);
      const config = formatLuckyDrawConfig(cfgRow);

      const totals = await db.queryOne<{ total_tickets: number; total_participants: number }>(
        `SELECT COUNT(*) AS total_tickets, COUNT(DISTINCT user_id) AS total_participants
         FROM lucky_draw_tickets`,
      );
      const myCountRow = await db.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM lucky_draw_tickets WHERE user_id = ?',
        [userId],
      );
      const myTickets = await db.query<Record<string, any>>(
        `SELECT id, ticket_code, user_id, price, created_at
         FROM lucky_draw_tickets
         WHERE user_id = ?
         ORDER BY id DESC
         LIMIT 200`,
        [userId],
      );
      const freshUser = await db.queryOne<Record<string, any>>(
        'SELECT deposit_balance FROM users WHERE id = ?',
        [userId],
      );

      const totalTickets = Number(totals?.total_tickets || 0);
      const myTicketsCount = Number(myCountRow?.cnt || 0);
      const chancePercent =
        totalTickets > 0 ? Math.round((myTicketsCount / totalTickets) * 10000) / 100 : 0;

      res.json({
        config,
        total_tickets: totalTickets,
        total_participants: Number(totals?.total_participants || 0),
        my_tickets_count: myTicketsCount,
        my_chance_percent: chancePercent,
        deposit_balance: roundMoney(Number(freshUser?.deposit_balance || 0)),
        my_tickets: myTickets.map((t) => ({
          id: Number(t.id),
          ticket_code: String(t.ticket_code),
          user_id: Number(t.user_id),
          price: roundMoney(Number(t.price)),
          created_at: String(t.created_at),
        })),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not load Lucky Draw details.' });
    }
  });

  app.post('/api/lucky-draw/buy', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const userId = req.currentUser!.id;
      const qtyRaw = Number(req.body?.quantity);
      const quantity = Number.isFinite(qtyRaw) ? Math.floor(qtyRaw) : 0;
      if (quantity < 1 || quantity > 100) {
        return res.status(400).json({ error: 'Please select between 1 and 100 tickets per purchase.' });
      }

      const cfgRow = await ensureLuckyDrawConfig(db);
      if (cfgRow.status === 'announced') {
        return res.status(400).json({ error: 'This Lucky Draw round has already announced winners.' });
      }
      const endsDate = parseSqlDate(cfgRow.draw_ends_at);
      if (endsDate && endsDate.getTime() <= Date.now()) {
        return res.status(400).json({ error: 'This Lucky Draw timer has ended. Wait for winner announcement.' });
      }

      const ticketPrice = roundMoney(Math.max(1, Number(cfgRow.ticket_price || 100)));
      const totalCost = roundMoney(ticketPrice * quantity);
      const nowStr = toSqlDate();

      const result = await db.transaction(async (tx) => {
        const debit = await tx.execute(
          `UPDATE users
           SET deposit_balance = deposit_balance - ?, updated_at = ?
           WHERE id = ? AND deposit_balance >= ?`,
          [totalCost, nowStr, userId, totalCost],
        );
        if (debit.affectedRows === 0) {
          throw Object.assign(
            new Error(
              `Insufficient Deposit Balance. You need Rs ${totalCost.toLocaleString('en-PK')} to buy ${quantity} ticket${quantity > 1 ? 's' : ''}.`,
            ),
            { statusCode: 400 },
          );
        }

        const purchased: Array<{ id: number; ticket_code: string; user_id: number; price: number; created_at: string }> = [];
        for (let i = 0; i < quantity; i++) {
          let inserted = false;
          for (let attempt = 0; attempt < 8; attempt++) {
            const code = generateLuckyTicketCode();
            try {
              const ins = await tx.execute(
                `INSERT INTO lucky_draw_tickets (ticket_code, user_id, price, created_at)
                 VALUES (?, ?, ?, ?)`,
                [code, userId, ticketPrice, nowStr],
              );
              purchased.push({
                id: ins.insertId,
                ticket_code: code,
                user_id: userId,
                price: ticketPrice,
                created_at: nowStr,
              });
              inserted = true;
              break;
            } catch {
              // retry on rare code collision
            }
          }
          if (!inserted) {
            throw new Error('Could not generate unique ticket code. Please try again.');
          }
        }

        await tx.execute(
          `INSERT INTO transactions (user_id, type, direction, balance_type, amount, meta_json, description, status, created_at)
           VALUES (?, 'lucky_draw', 'debit', 'deposit', ?, ?, ?, 'completed', ?)`,
          [
            userId,
            totalCost,
            JSON.stringify({
              quantity,
              ticket_price: ticketPrice,
              ticket_codes: purchased.map((p) => p.ticket_code),
            }),
            `Lucky Draw — ${quantity} ticket${quantity > 1 ? 's' : ''} purchased`,
            nowStr,
          ],
        );

        const freshUser = await tx.queryOne<Record<string, any>>('SELECT * FROM users WHERE id = ?', [userId]);
        const totals = await tx.queryOne<{ total_tickets: number }>(
          'SELECT COUNT(*) AS total_tickets FROM lucky_draw_tickets',
        );
        const myCount = await tx.queryOne<{ cnt: number }>(
          'SELECT COUNT(*) AS cnt FROM lucky_draw_tickets WHERE user_id = ?',
          [userId],
        );

        return {
          user: sanitizeUser(freshUser),
          purchased,
          total_tickets: Number(totals?.total_tickets || 0),
          my_tickets_count: Number(myCount?.cnt || 0),
        };
      });

      const chancePercent =
        result.total_tickets > 0
          ? Math.round((result.my_tickets_count / result.total_tickets) * 10000) / 100
          : 0;

      res.status(201).json({
        message: `${quantity} Lucky Draw ticket${quantity > 1 ? 's' : ''} purchased!`,
        user: result.user,
        purchased_tickets: result.purchased,
        total_tickets: result.total_tickets,
        my_tickets_count: result.my_tickets_count,
        my_chance_percent: chancePercent,
      });
    } catch (err: any) {
      res.status(Number(err?.statusCode) || 500).json({
        error: err.message || 'Could not purchase Lucky Draw tickets.',
      });
    }
  });

  app.get('/api/admin/lucky-draw', requireAdmin, async (_req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const cfgRow = await ensureLuckyDrawConfig(db);
      const config = formatLuckyDrawConfig(cfgRow);

      const totals = await db.queryOne<{
        total_tickets: number;
        total_revenue: number;
        total_participants: number;
      }>(
        `SELECT COUNT(*) AS total_tickets,
                COALESCE(SUM(price), 0) AS total_revenue,
                COUNT(DISTINCT user_id) AS total_participants
         FROM lucky_draw_tickets`,
      );
      const totalTickets = Number(totals?.total_tickets || 0);

      const summaryRows = await db.query<Record<string, any>>(
        `SELECT t.user_id,
                u.full_name,
                u.mobile,
                u.refer_code,
                COUNT(t.id) AS ticket_count,
                COALESCE(SUM(t.price), 0) AS total_spent,
                MAX(t.created_at) AS last_purchased_at
         FROM lucky_draw_tickets t
         INNER JOIN users u ON u.id = t.user_id
         GROUP BY t.user_id, u.full_name, u.mobile, u.refer_code
         ORDER BY ticket_count DESC, last_purchased_at DESC`,
      );

      const ticketRows = await db.query<Record<string, any>>(
        `SELECT t.id, t.ticket_code, t.user_id, t.price, t.created_at,
                u.full_name, u.mobile, u.refer_code
         FROM lucky_draw_tickets t
         INNER JOIN users u ON u.id = t.user_id
         ORDER BY t.id DESC
         LIMIT 500`,
      );

      res.json({
        config,
        stats: {
          total_tickets: totalTickets,
          total_revenue: roundMoney(Number(totals?.total_revenue || 0)),
          total_participants: Number(totals?.total_participants || 0),
        },
        user_summaries: summaryRows.map((r) => {
          const count = Number(r.ticket_count || 0);
          return {
            user_id: Number(r.user_id),
            full_name: String(r.full_name || 'Unknown'),
            mobile: String(r.mobile || ''),
            refer_code: String(r.refer_code || ''),
            ticket_count: count,
            total_spent: roundMoney(Number(r.total_spent || 0)),
            chance_percent: totalTickets > 0 ? Math.round((count / totalTickets) * 10000) / 100 : 0,
            last_purchased_at: String(r.last_purchased_at || ''),
          };
        }),
        tickets: ticketRows.map((t) => ({
          id: Number(t.id),
          ticket_code: String(t.ticket_code),
          user_id: Number(t.user_id),
          price: roundMoney(Number(t.price || 0)),
          created_at: String(t.created_at),
          full_name: String(t.full_name || 'Unknown'),
          mobile: String(t.mobile || ''),
          refer_code: String(t.refer_code || ''),
        })),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not load Lucky Draw admin data.' });
    }
  });

  app.put('/api/admin/lucky-draw', requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const existing = await ensureLuckyDrawConfig(db);

      const title = String(req.body?.title ?? existing.title ?? 'Grand 3D Lucky Draw').trim().slice(0, 140) || 'Grand 3D Lucky Draw';
      const priceNum = Number(req.body?.ticket_price ?? existing.ticket_price ?? 100);
      if (!Number.isFinite(priceNum) || priceNum < 1 || priceNum > 1000000) {
        return res.status(400).json({ error: 'Ticket price must be between Rs 1 and Rs 1,000,000.' });
      }
      const status = req.body?.status === 'announced' ? 'announced' : 'active';

      let drawEndsAt = String(existing.draw_ends_at);
      if (req.body?.reset_days) {
        const days = Math.max(1, Math.min(365, Math.floor(Number(req.body.reset_days))));
        drawEndsAt = toSqlDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
      } else if (typeof req.body?.draw_ends_at === 'string' && req.body.draw_ends_at.trim()) {
        const parsed = new Date(req.body.draw_ends_at.trim());
        if (!Number.isNaN(parsed.getTime())) {
          drawEndsAt = toSqlDate(parsed);
        }
      }

      const cleanField = (v: unknown, max = 120) => String(v ?? '').trim().slice(0, max);

      await db.execute(
        `UPDATE lucky_draw_config
         SET title = ?,
             ticket_price = ?,
             draw_ends_at = ?,
             status = ?,
             winner_1_name = ?, winner_1_ticket = ?, winner_1_prize = ?,
             winner_2_name = ?, winner_2_ticket = ?, winner_2_prize = ?,
             winner_3_name = ?, winner_3_ticket = ?, winner_3_prize = ?,
             updated_at = ?
         WHERE id = 1`,
        [
          title,
          roundMoney(priceNum),
          drawEndsAt,
          status,
          cleanField(req.body?.winner_1_name, 120) || null,
          cleanField(req.body?.winner_1_ticket, 40) || null,
          cleanField(req.body?.winner_1_prize, 120) || '24K Gold Collection / Pro Laptop',
          cleanField(req.body?.winner_2_name, 120) || null,
          cleanField(req.body?.winner_2_ticket, 40) || null,
          cleanField(req.body?.winner_2_prize, 120) || 'Flagship 5G Smartphone',
          cleanField(req.body?.winner_3_name, 120) || null,
          cleanField(req.body?.winner_3_ticket, 40) || null,
          cleanField(req.body?.winner_3_prize, 120) || 'Smart Inverter Washing Machine',
          toSqlDate(),
        ],
      );

      const updated = await db.queryOne<Record<string, any>>('SELECT * FROM lucky_draw_config WHERE id = 1');
      res.json({
        message: 'Lucky Draw settings & winners updated successfully!',
        config: formatLuckyDrawConfig(updated!),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not update Lucky Draw settings.' });
    }
  });

  // Return JSON 404 for unknown API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global Express JSON error handler so unhandled route/body errors never crash or leak raw stack traces
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[HOOR-2027] Express error:', err?.message || err);
    if (res.headersSent) return;
    res.status(Number(err?.statusCode || err?.status) || 500).json({
      error: err?.message || 'Internal server error.',
    });
  });

  // Vite dev server or production static files (compiled dist-server automatically runs in production mode)
  const isRunningCompiled = Boolean(
    process.argv[1]?.replace(/\\/g, '/').includes('dist-server'),
  );
  const distPath = path.resolve(process.cwd(), 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (isRunningCompiled && fs.existsSync(distPath));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const publicPath = path.resolve(process.cwd(), 'public');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
    }
    if (fs.existsSync(publicPath)) {
      app.use(express.static(publicPath));
    }
    if (fs.existsSync(distPath)) {
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const rawPort = process.env.PORT;
  if (rawPort && !/^\d+$/.test(rawPort)) {
    httpServer.listen(rawPort, () => {
      console.log(`[HOOR-2027] Server listening on socket ${rawPort}`);
    });
  } else {
    const port = Number(rawPort || 3000);
    httpServer.listen(port, '0.0.0.0', () => {
      console.log(`[HOOR-2027] Server running on http://localhost:${port}`);
    });
  }
}

function safeJsonParse(str: string): Record<string, any> | null {
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

startServer().catch((err) => {
  console.error('[HOOR-2027] Fatal startup error:', err);
  process.exit(1);
});
