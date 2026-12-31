export interface User {
  id: number;
  full_name: string;
  mobile: string;
  refer_code: string;
  referred_by_id: number | null;
  role: 'admin' | 'user';
  is_banned?: boolean;
  is_chat_blocked?: boolean;
  deposit_balance: number;
  wallet_balance: number;
  avatar_seed: string;
  withdraw_method_id: number | null;
  withdraw_method_name: string | null;
  withdraw_account_number: string | null;
  withdraw_account_title: string | null;
  created_at: string;
}

export interface PublicSettings {
  site_name: string;
  site_logo_url: string;
  quick_amounts: number[];
  withdrawal_rules: string[];
  min_withdrawal: number;
  min_deposit?: number;
  min_plan_price?: number;
  referral_l1_percent: number;
  referral_l2_percent: number;
  referral_l3_percent: number;
  support_info: string;
  free_reward_amount?: number;
  whatsapp_channel_url?: string;
  certificate_1_url?: string;
  certificate_2_url?: string;
  imgbb_configured: boolean;
  has_users?: boolean;
}

export interface Plan {
  id: number;
  name: string;
  image_url: string | null;
  price: number;
  daily_earning: number;
  duration_days: number;
  total_return: number;
  first_earning_type: 'instant' | 'after_24h';
  is_active: boolean | number;
  created_at: string;
}

export interface UserPlan {
  id: number;
  user_id: number;
  plan_id: number;
  plan_name: string;
  plan_image_url: string | null;
  price: number;
  daily_earning: number;
  duration_days: number;
  total_return: number;
  first_earning_type: 'instant' | 'after_24h';
  days_paid: number;
  total_earned: number;
  activation_source: 'user' | 'team_leader';
  status: 'active' | 'completed';
  started_at: string;
  next_earning_at: string | null;
  completed_at: string | null;
}

export interface PaymentMethod {
  id: number;
  type: 'deposit' | 'withdrawal';
  name: string;
  account_number: string | null;
  account_holder_name: string | null;
  logo_url: string | null;
  is_active: boolean | number;
}

export interface DepositRecord {
  id: number;
  user_id: number;
  amount: number;
  method_id: number | null;
  method_name: string;
  screenshot_url: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  full_name?: string;
  mobile?: string;
  refer_code?: string;
}

export interface WithdrawalRecord {
  id: number;
  user_id: number;
  requested_amount: number;
  tax_percent: number;
  tax_amount: number;
  net_amount: number;
  method_id: number | null;
  method_name: string;
  method_logo_url?: string | null;
  account_number: string;
  account_title: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  full_name?: string;
  mobile?: string;
  refer_code?: string;
}

export interface TransactionRecord {
  id: number;
  user_id: number;
  type: string;
  direction: 'credit' | 'debit';
  balance_type: 'deposit' | 'wallet';
  amount: number;
  meta: Record<string, any> | null;
  description: string;
  status: string;
  created_at: string;
}

export interface TeamMember {
  id: number;
  level: 1 | 2 | 3;
  full_name: string;
  mobile: string;
  refer_code: string;
  avatar_seed: string;
  join_date: string;
  deposit_balance: number;
  wallet_balance: number;
  total_deposit: number;
  active_plans_count: number;
  active_invested: number;
  total_earnings: number;
  commission_generated: number;
  direct_team_size: number;
  is_banned?: boolean;
}

export interface TeamPayload {
  refer_code: string;
  rates: { 1: number; 2: number; 3: number };
  levels: { 1: TeamMember[]; 2: TeamMember[]; 3: TeamMember[] };
  counts: { 1: number; 2: number; 3: number; total: number };
  commissionByLevel: { 1: number; 2: number; 3: number };
  totalCommission: number;
}

export type AppRoute =
  | 'dashboard'
  | 'plans'
  | 'deposit'
  | 'withdraw'
  | 'team'
  | 'more'
  | 'tx-history'
  | 'deposit-history'
  | 'withdraw-history'
  | 'promo'
  | 'my-plans'
  | 'bind-account'
  | 'support'
  | 'live-chat'
  | 'lucky-draw'
  | 'admin';

export interface WhatsAppRewardRecord {
  id: number;
  user_id: number;
  screenshot_url: string;
  reward_amount: number;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  full_name?: string;
  mobile?: string;
  refer_code?: string;
}

export interface ChatReplyPreview {
  id: number;
  sender_role: 'user' | 'admin';
  message: string;
  image_url: string | null;
}

export interface ChatStatusReplyPreview {
  id: number;
  media_type: 'image' | 'text';
  image_url: string | null;
  caption: string;
  bg_color: string | null;
}

export interface ChatMessage {
  id: number;
  conversation_user_id: number;
  sender_id: number;
  sender_role: 'user' | 'admin';
  message: string;
  image_url: string | null;
  reactions: Record<string, number[]>;
  reply_to_id: number | null;
  reply_to?: ChatReplyPreview | null;
  reply_status_id?: number | null;
  reply_status?: ChatStatusReplyPreview | null;
  is_read_by_admin: boolean;
  is_read_by_user: boolean;
  created_at: string;
}

export interface ChatThreadSummary {
  user_id: number;
  full_name: string;
  mobile: string;
  refer_code: string;
  avatar_seed: string;
  role: 'admin' | 'user';
  is_banned: boolean;
  is_chat_blocked: boolean;
  online: boolean;
  unread_count: number;
  last_message_id: number | null;
  last_message: string | null;
  last_sender_role: 'user' | 'admin' | null;
  last_is_read: boolean;
  last_message_at: string | null;
}

export interface ChatStatusViewer {
  user_id: number;
  full_name: string;
  mobile: string;
  avatar_seed: string;
  viewed_at: string;
}

export interface ChatStatusLiker {
  user_id: number;
  full_name: string;
  mobile: string;
  avatar_seed: string;
  liked_at: string;
}

export interface ChatStatusItem {
  id: number;
  admin_id: number;
  media_type: 'image' | 'text';
  image_url: string | null;
  caption: string;
  bg_color: string | null;
  created_at: string;
  expires_at: string;
  viewed_by_me?: boolean;
  liked_by_me?: boolean;
  views_count?: number;
  likes_count?: number;
}

export type AdminTab =
  | 'overview'
  | 'users'
  | 'live-chat'
  | 'deposits'
  | 'withdrawals'
  | 'whatsapp-screenshots'
  | 'plans'
  | 'team-leader'
  | 'promos'
  | 'deposit-methods'
  | 'withdrawal-methods'
  | 'lucky-draw'
  | 'settings';

export interface LuckyDrawWinnerSlot {
  rank: 1 | 2 | 3;
  name: string;
  ticket_code: string;
  prize: string;
}

export interface LuckyDrawConfig {
  id: number;
  title: string;
  ticket_price: number;
  draw_ends_at: string;
  status: 'active' | 'announced';
  winners: LuckyDrawWinnerSlot[];
  updated_at: string;
}

export interface LuckyDrawTicket {
  id: number;
  ticket_code: string;
  user_id: number;
  price: number;
  created_at: string;
  full_name?: string;
  mobile?: string;
  refer_code?: string;
}

export interface LuckyDrawUserSummary {
  user_id: number;
  full_name: string;
  mobile: string;
  refer_code: string;
  ticket_count: number;
  total_spent: number;
  chance_percent: number;
  last_purchased_at: string;
}
