import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { CircleDot, MessageCircle } from 'lucide-react';
import { api } from '../lib/api';
import { playChatReceiveSound, playChatStatusSound } from '../lib/chatSounds';
import { useChatSocket } from '../lib/useChatSocket';
import type { ChatWsEvent } from '../lib/useChatSocket';
import type { User } from '../types';

export function LiveChatLauncher({
  user,
  onOpenFullChat,
  onUserUpdate,
  notify,
}: {
  user: User;
  onOpenFullChat: () => void;
  onUserUpdate: (u: User) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [unseenStatuses, setUnseenStatuses] = useState(0);

  const refreshCounts = useCallback(async () => {
    try {
      const res = await api<{
        unread_count: number;
        unseen_statuses?: number;
        is_chat_blocked: boolean;
      }>('/api/chat/unread-count');
      setUnreadCount(Number(res.unread_count || 0));
      setUnseenStatuses(Number(res.unseen_statuses || 0));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshCounts();
  }, [refreshCounts, user.id]);

  const handleWsEvent = useCallback(
    (evt: ChatWsEvent) => {
      if (evt.type === 'chat:message' && evt.message.conversation_user_id === user.id) {
        if (evt.message.sender_role === 'admin') {
          playChatReceiveSound();
          setUnreadCount((c) => c + 1);
        }
      } else if (evt.type === 'chat:statuses_updated') {
        playChatStatusSound();
        void refreshCounts();
      } else if (evt.type === 'chat:status' && evt.userId === user.id) {
        if (typeof evt.is_chat_blocked === 'boolean') {
          onUserUpdate({ ...user, is_chat_blocked: evt.is_chat_blocked });
          if (evt.is_chat_blocked) {
            notify('Your live chat access has been blocked by the administrator.', 'error');
          } else {
            notify('Your live chat access has been restored.', 'success');
          }
        }
      }
    },
    [notify, onUserUpdate, refreshCounts, user],
  );

  const { connected } = useChatSocket({
    enabled: Boolean(user.id),
    identityKey: `launcher-${user.id}-${user.role}`,
    onEvent: handleWsEvent,
  });

  if (typeof document === 'undefined') return null;

  return createPortal(
    <motion.button
      type="button"
      data-no-morph="true"
      initial={{ scale: 0.8, opacity: 0, y: 14 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      whileHover={{ scale: 1.07, y: -2 }}
      whileTap={{ scale: 0.93 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
      onClick={onOpenFullChat}
      aria-label="Open Full-Page Live Support Chat"
      className="fixed bottom-[94px] right-3.5 z-[120] flex h-13 items-center gap-2 rounded-2xl border-2 border-white border-b-[4px] border-b-[#075E54] bg-gradient-to-r from-[#25D366] via-[#00A884] to-[#075E54] px-3.5 text-white shadow-[0_14px_30px_-8px_rgba(7,94,84,0.65)] sm:bottom-6 sm:right-6"
    >
      <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-white/18">
        <MessageCircle className="h-4.5 w-4.5 text-white" />
        <span
          className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#075E54] ${
            connected ? 'bg-[#25D366]' : 'bg-amber-300'
          }`}
        />
      </div>
      <span className="hidden text-xs font-extrabold tracking-tight sm:inline">Live Chat</span>
      {unseenStatuses > 0 && unreadCount === 0 && (
        <span
          title="New Admin Status"
          className="inline-flex h-5 items-center gap-0.5 rounded-full bg-white px-1.5 text-[10px] font-extrabold text-[#008069]"
        >
          <CircleDot className="h-3 w-3 text-[#25D366]" />
          <span>{unseenStatuses}</span>
        </span>
      )}
      {unreadCount > 0 && (
        <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1.5 tabular-nums text-[10px] font-extrabold text-white ring-2 ring-white">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </motion.button>,
    document.body,
  );
}
