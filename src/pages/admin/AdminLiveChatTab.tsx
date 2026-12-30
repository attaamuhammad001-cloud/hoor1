import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Ban,
  CheckCheck,
  CircleDot,
  Eye,
  ImagePlus,
  Loader2,
  LogIn,
  MessageCircle,
  MessageSquareOff,
  Plus,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Type,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api, HOOR_LOGO_PATH, uploadChatPhoto } from '../../lib/api';
import {
  isChatMuted,
  playChatBlockedSound,
  playChatReactSound,
  playChatReceiveSound,
  playChatSendSound,
  playChatStatusSound,
  playChatTickSound,
  setChatMuted,
} from '../../lib/chatSounds';
import { useChatSocket } from '../../lib/useChatSocket';
import type { ChatWsEvent } from '../../lib/useChatSocket';
import type { ChatMessage, ChatStatusItem, ChatThreadSummary, User } from '../../types';
import {
  ChatMessageBubble,
  formatWhatsAppTime,
  TypingDotsBubble,
} from '../../components/ChatMessageBubble';
import { WhatsAppStatusViewer } from '../../components/WhatsAppStatusViewer';
import { NftAvatar } from '../../components/NftAvatar';
import { LoadingSkeleton } from '../../components/UI';

const STATUS_BG_SWATCHES = [
  '#075E54',
  '#008069',
  '#0B409C',
  '#7E22CE',
  '#B45309',
  '#991B1B',
  '#111B21',
];

const ADMIN_QUICK_REPLIES = [
  'Assalam-o-Alaikum, how can I help you?',
  'Your deposit has been approved ✅',
  'Please send your payment screenshot 📷',
  'Your withdrawal is being processed ⏳',
];

function sortThreadsNewestTop(list: ChatThreadSummary[]): ChatThreadSummary[] {
  return [...list].sort((a, b) => {
    const aId = a.last_message_id || 0;
    const bId = b.last_message_id || 0;
    if (bId !== aId) return bId - aId;
    if (b.unread_count !== a.unread_count) return b.unread_count - a.unread_count;
    return Number(b.online) - Number(a.online) || b.user_id - a.user_id;
  });
}

export function AdminLiveChatTab({
  notify,
  onLoginAs,
  onPendingChange,
}: {
  notify: (msg: string, type?: 'success' | 'error') => void;
  onLoginAs: (userId: number) => Promise<void>;
  onPendingChange?: () => void;
}) {
  const [sidebarTab, setSidebarTab] = useState<'chats' | 'status' | 'blocked'>('chats');
  const [chatFilter, setChatFilter] = useState<'all' | 'unread' | 'online'>('all');

  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [typingUsers, setTypingUsers] = useState<Record<number, boolean>>({});

  const [adminActorId, setAdminActorId] = useState(0);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedOnline, setSelectedOnline] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [pendingPhotoUrl, setPendingPhotoUrl] = useState<string | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // WhatsApp Statuses State
  const [statuses, setStatuses] = useState<ChatStatusItem[]>([]);
  const [loadingStatuses, setLoadingStatuses] = useState(false);
  const [statusComposerOpen, setStatusComposerOpen] = useState(false);
  const [statusType, setStatusType] = useState<'image' | 'text'>('image');
  const [statusCaption, setStatusCaption] = useState('');
  const [statusBgColor, setStatusBgColor] = useState(STATUS_BG_SWATCHES[0]);
  const [statusDurationHours, setStatusDurationHours] = useState(24);
  const [statusPhotoUrl, setStatusPhotoUrl] = useState<string | null>(null);
  const [statusPreviewUrl, setStatusPreviewUrl] = useState<string | null>(null);
  const [uploadingStatusPhoto, setUploadingStatusPhoto] = useState(false);
  const [postingStatus, setPostingStatus] = useState(false);
  const [statusViewerOpen, setStatusViewerOpen] = useState(false);
  const [statusViewerIdx, setStatusViewerIdx] = useState(0);

  const [busyAction, setBusyAction] = useState<'ban' | 'chat-block' | 'login-as' | null>(null);
  const [muted, setMuted] = useState(() => isChatMuted());

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const statusFileRef = useRef<HTMLInputElement | null>(null);
  const replyInputRef = useRef<HTMLInputElement | null>(null);
  const selectedIdRef = useRef<number | null>(null);
  selectedIdRef.current = selectedUserId;

  const scrollToBottom = useCallback((smooth = true) => {
    window.requestAnimationFrame(() => {
      listEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    });
  }, []);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl && pendingPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(pendingPreviewUrl);
      }
      if (statusPreviewUrl && statusPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(statusPreviewUrl);
      }
    };
  }, [pendingPreviewUrl, statusPreviewUrl]);

  const clearPendingPhoto = () => {
    if (pendingPreviewUrl && pendingPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(pendingPreviewUrl);
    }
    setPendingPreviewUrl(null);
    setPendingPhotoUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const clearStatusComposer = () => {
    if (statusPreviewUrl && statusPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(statusPreviewUrl);
    }
    setStatusPreviewUrl(null);
    setStatusPhotoUrl(null);
    setStatusCaption('');
    if (statusFileRef.current) statusFileRef.current.value = '';
  };

  const loadThreads = useCallback(
    async (q = search) => {
      try {
        const res = await api<{ threads: ChatThreadSummary[] }>(
          `/api/admin/chat/threads?search=${encodeURIComponent(q)}`,
        );
        setThreads(sortThreadsNewestTop(res.threads || []));
      } catch (err: any) {
        notify(err.message || 'Failed to load chat threads.', 'error');
      } finally {
        setLoadingThreads(false);
      }
    },
    [notify, search],
  );

  const loadStatuses = useCallback(async () => {
    setLoadingStatuses(true);
    try {
      const res = await api<{ statuses: ChatStatusItem[] }>('/api/admin/chat/statuses');
      setStatuses(res.statuses || []);
    } catch {
      // ignore
    } finally {
      setLoadingStatuses(false);
    }
  }, []);

  const openThread = useCallback(
    async (userId: number) => {
      playChatTickSound();
      setSelectedUserId(userId);
      setLoadingMessages(true);
      setReplyingTo(null);
      try {
        const res = await api<{
          admin_id?: number;
          user: User;
          online: boolean;
          messages: ChatMessage[];
        }>(`/api/admin/chat/threads/${userId}`);
        if (res.admin_id) setAdminActorId(res.admin_id);
        setSelectedUser(res.user);
        setSelectedOnline(Boolean(res.online));
        setMessages(res.messages || []);
        setThreads((prev) =>
          prev.map((t) => (t.user_id === userId ? { ...t, unread_count: 0 } : t)),
        );
        onPendingChange?.();
        scrollToBottom(false);
      } catch (err: any) {
        notify(err.message || 'Failed to load conversation.', 'error');
      } finally {
        setLoadingMessages(false);
      }
    },
    [notify, onPendingChange, scrollToBottom],
  );

  useEffect(() => {
    void loadThreads(search);
    void loadStatuses();
  }, [loadStatuses, loadThreads, search]);

  const handleWsEvent = useCallback(
    (evt: ChatWsEvent) => {
      if (evt.type === 'chat:connected') {
        if (evt.userId) setAdminActorId((curr) => curr || evt.userId);
        return;
      }

      if (evt.type === 'chat:presence') {
        setThreads((prev) =>
          prev.map((t) => (t.user_id === evt.userId ? { ...t, online: evt.online } : t)),
        );
        if (selectedIdRef.current === evt.userId) {
          setSelectedOnline(evt.online);
        }
        return;
      }

      if (evt.type === 'chat:status') {
        setThreads((prev) =>
          prev.map((t) =>
            t.user_id === evt.userId
              ? {
                  ...t,
                  is_chat_blocked:
                    typeof evt.is_chat_blocked === 'boolean'
                      ? evt.is_chat_blocked
                      : t.is_chat_blocked,
                  is_banned: typeof evt.is_banned === 'boolean' ? evt.is_banned : t.is_banned,
                }
              : t,
          ),
        );
        if (selectedIdRef.current === evt.userId) {
          setSelectedUser((prev) =>
            prev
              ? {
                  ...prev,
                  is_chat_blocked:
                    typeof evt.is_chat_blocked === 'boolean'
                      ? evt.is_chat_blocked
                      : prev.is_chat_blocked,
                  is_banned: typeof evt.is_banned === 'boolean' ? evt.is_banned : prev.is_banned,
                }
              : prev,
          );
        }
        return;
      }

      if (evt.type === 'chat:statuses_updated') {
        void loadStatuses();
        return;
      }

      if (evt.type === 'chat:typing' && evt.sender_role === 'user' && evt.userId) {
        const uid = evt.userId;
        setTypingUsers((prev) => ({ ...prev, [uid]: Boolean(evt.typing) }));
        if (evt.typing && selectedIdRef.current === uid) {
          scrollToBottom(true);
        }
        return;
      }

      if (evt.type === 'chat:reaction') {
        if (selectedIdRef.current === evt.conversation_user_id) {
          setMessages((prev) =>
            prev.map((m) => (m.id === evt.messageId ? { ...m, reactions: evt.reactions } : m)),
          );
        }
        return;
      }

      if (evt.type === 'chat:read') {
        if (evt.reader_role === 'user') {
          if (selectedIdRef.current === evt.conversation_user_id) {
            setMessages((prev) =>
              prev.map((m) =>
                m.sender_role === 'admin' ? { ...m, is_read_by_user: true } : m,
              ),
            );
          }
          setThreads((prev) =>
            prev.map((t) =>
              t.user_id === evt.conversation_user_id && t.last_sender_role === 'admin'
                ? { ...t, last_is_read: true }
                : t,
            ),
          );
        }
        return;
      }

      if (evt.type === 'chat:threads_dirty') {
        void loadThreads(search);
        onPendingChange?.();
        return;
      }

      if (evt.type === 'chat:message') {
        const msg = evt.message;
        const activeTarget = selectedIdRef.current;

        if (msg.sender_role === 'user') {
          playChatReceiveSound();
        }

        // Immediately push this chat to the very top of the thread list!
        setThreads((prev) => {
          const previewText = msg.message.trim() || (msg.image_url ? '📷 Photo' : '');
          const updated = prev.map((t) => {
            if (t.user_id !== msg.conversation_user_id) return t;
            const isViewingNow = activeTarget === msg.conversation_user_id;
            return {
              ...t,
              last_message_id: msg.id,
              last_message: previewText,
              last_sender_role: msg.sender_role,
              last_is_read: msg.sender_role === 'user' ? isViewingNow : false,
              last_message_at: msg.created_at,
              unread_count:
                msg.sender_role === 'user' && !isViewingNow
                  ? t.unread_count + 1
                  : msg.sender_role === 'admin'
                    ? 0
                    : t.unread_count,
            };
          });
          return sortThreadsNewestTop(updated);
        });

        setTypingUsers((prev) => ({ ...prev, [msg.conversation_user_id]: false }));

        if (activeTarget === msg.conversation_user_id) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            return [...prev, msg];
          });
          scrollToBottom(true);
          if (msg.sender_role === 'user') {
            void api(`/api/admin/chat/threads/${msg.conversation_user_id}/mark-read`, {
              method: 'POST',
            }).catch(() => {});
          }
        }
        onPendingChange?.();
      }
    },
    [loadStatuses, loadThreads, onPendingChange, scrollToBottom, search],
  );

  const { connected, sendTyping } = useChatSocket({
    enabled: true,
    identityKey: 'admin-whatsapp-chat',
    onEvent: handleWsEvent,
  });

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setChatMuted(next);
    if (!next) playChatTickSound();
  };

  const handlePickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Only photo files are allowed.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify('Photo must be 5 MB or smaller.', 'error');
      return;
    }
    const localUrl = URL.createObjectURL(file);
    if (pendingPreviewUrl && pendingPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(pendingPreviewUrl);
    }
    setPendingPreviewUrl(localUrl);
    setPendingPhotoUrl(null);
    setUploadingPhoto(true);
    try {
      const uploadedUrl = await uploadChatPhoto(file);
      setPendingPhotoUrl(uploadedUrl);
    } catch (err: any) {
      notify(err.message || 'Could not upload photo.', 'error');
      clearPendingPhoto();
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePickStatusPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Only photo files are allowed.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify('Photo must be 5 MB or smaller.', 'error');
      return;
    }
    const localUrl = URL.createObjectURL(file);
    if (statusPreviewUrl && statusPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(statusPreviewUrl);
    }
    setStatusPreviewUrl(localUrl);
    setStatusPhotoUrl(null);
    setUploadingStatusPhoto(true);
    try {
      const uploadedUrl = await uploadChatPhoto(file);
      setStatusPhotoUrl(uploadedUrl);
    } catch (err: any) {
      notify(err.message || 'Could not upload status photo.', 'error');
      setStatusPreviewUrl(null);
    } finally {
      setUploadingStatusPhoto(false);
    }
  };

  const handlePostStatus = async (e: FormEvent) => {
    e.preventDefault();
    if (postingStatus || uploadingStatusPhoto) return;
    if (statusType === 'image' && !statusPhotoUrl) {
      notify('Please choose a photo first.', 'error');
      return;
    }
    if (statusType === 'text' && !statusCaption.trim()) {
      notify('Please write status text first.', 'error');
      return;
    }
    setPostingStatus(true);
    try {
      await api('/api/admin/chat/statuses', {
        method: 'POST',
        body: JSON.stringify({
          media_type: statusType,
          image_url: statusType === 'image' ? statusPhotoUrl : undefined,
          caption: statusCaption.trim(),
          bg_color: statusBgColor,
          duration_hours: statusDurationHours,
        }),
      });
      playChatStatusSound();
      notify('WhatsApp Status posted to all users!', 'success');
      clearStatusComposer();
      setStatusComposerOpen(false);
      await loadStatuses();
    } catch (err: any) {
      notify(err.message || 'Could not post status.', 'error');
    } finally {
      setPostingStatus(false);
    }
  };

  const handleDeleteStatus = async (statusId: number) => {
    try {
      await api(`/api/admin/chat/statuses/${statusId}`, { method: 'DELETE' });
      playChatTickSound();
      setStatuses((prev) => prev.filter((s) => s.id !== statusId));
      notify('Status removed.', 'success');
    } catch (err: any) {
      notify(err.message || 'Could not delete status.', 'error');
    }
  };

  const handleReact = async (messageId: number, emoji: string) => {
    const actor = adminActorId || 1;
    const prevSnapshot = messages;
    setMessages((curr) =>
      curr.map((m) => {
        if (m.id !== messageId) return m;
        const nextReactions = { ...(m.reactions || {}) };
        const arr = nextReactions[emoji] || [];
        if (arr.includes(actor)) {
          const filtered = arr.filter((id) => id !== actor);
          if (filtered.length > 0) nextReactions[emoji] = filtered;
          else delete nextReactions[emoji];
        } else {
          nextReactions[emoji] = [...arr, actor];
        }
        return { ...m, reactions: nextReactions };
      }),
    );
    playChatReactSound();
    try {
      const res = await api<{ reactions: Record<string, number[]> }>(
        `/api/chat/messages/${messageId}/react`,
        {
          method: 'POST',
          body: JSON.stringify({ emoji }),
        },
      );
      setMessages((curr) =>
        curr.map((m) => (m.id === messageId ? { ...m, reactions: res.reactions } : m)),
      );
    } catch (err: any) {
      setMessages(prevSnapshot);
      notify(err.message || 'Could not update reaction.', 'error');
    }
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedUserId || sending || uploadingPhoto) return;
    const text = replyText.trim();
    if (!text && !pendingPhotoUrl) return;
    setSending(true);
    sendTyping(false, selectedUserId);
    try {
      const res = await api<{ message: ChatMessage }>(
        `/api/admin/chat/threads/${selectedUserId}/reply`,
        {
          method: 'POST',
          body: JSON.stringify({
            message: text,
            image_url: pendingPhotoUrl || undefined,
            reply_to_id: replyingTo?.id || undefined,
          }),
        },
      );
      const sent = res.message;
      setReplyText('');
      setReplyingTo(null);
      clearPendingPhoto();
      playChatSendSound();
      setMessages((prev) => {
        if (prev.some((m) => m.id === sent.id)) return prev;
        return [...prev, sent];
      });
      setThreads((prev) => {
        const preview = sent.message.trim() || (sent.image_url ? '📷 Photo' : '');
        return sortThreadsNewestTop(
          prev.map((t) =>
            t.user_id === selectedUserId
              ? {
                  ...t,
                  last_message_id: sent.id,
                  last_message: preview,
                  last_sender_role: 'admin',
                  last_is_read: false,
                  last_message_at: sent.created_at,
                  unread_count: 0,
                }
              : t,
          ),
        );
      });
      scrollToBottom(true);
      onPendingChange?.();
    } catch (err: any) {
      notify(err.message || 'Could not send reply.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleToggleChatBlock = async () => {
    if (!selectedUser) return;
    const blocked = Boolean(selectedUser.is_chat_blocked);
    setBusyAction('chat-block');
    try {
      const res = await api<{ message: string; is_chat_blocked: boolean }>(
        `/api/admin/users/${selectedUser.id}/${blocked ? 'chat-unblock' : 'chat-block'}`,
        { method: 'POST' },
      );
      if (res.is_chat_blocked) playChatBlockedSound();
      notify(res.message, 'success');
      setSelectedUser((u) => (u ? { ...u, is_chat_blocked: res.is_chat_blocked } : u));
      setThreads((prev) =>
        prev.map((t) =>
          t.user_id === selectedUser.id ? { ...t, is_chat_blocked: res.is_chat_blocked } : t,
        ),
      );
    } catch (err: any) {
      notify(err.message || 'Could not update chat block.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleUserBan = async () => {
    if (!selectedUser) return;
    const banned = Boolean(selectedUser.is_banned);
    setBusyAction('ban');
    try {
      const res = await api<{ message: string; is_banned: boolean }>(
        `/api/admin/users/${selectedUser.id}/${banned ? 'unban' : 'ban'}`,
        { method: 'POST' },
      );
      if (res.is_banned) playChatBlockedSound();
      notify(res.message, 'success');
      setSelectedUser((u) => (u ? { ...u, is_banned: res.is_banned } : u));
      setThreads((prev) =>
        prev.map((t) => (t.user_id === selectedUser.id ? { ...t, is_banned: res.is_banned } : t)),
      );
    } catch (err: any) {
      notify(err.message || 'Could not update user status.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoginAsUser = async () => {
    if (!selectedUser) return;
    setBusyAction('login-as');
    try {
      await onLoginAs(selectedUser.id);
    } finally {
      setBusyAction(null);
    }
  };

  const totalUnreadChats = threads.reduce((acc, t) => acc + t.unread_count, 0);
  const blockedThreads = threads.filter((t) => t.is_banned || t.is_chat_blocked);
  const filteredChatThreads = threads.filter((t) => {
    if (chatFilter === 'unread') return t.unread_count > 0;
    if (chatFilter === 'online') return t.online;
    return true;
  });

  const canSendReply =
    !sending && !uploadingPhoto && (Boolean(replyText.trim()) || Boolean(pendingPhotoUrl));

  return (
    <div className="space-y-3">
      {/* Authentic WhatsApp Web Split Console */}
      <div className="grid h-[calc(100vh-120px)] min-h-[580px] overflow-hidden rounded-3xl border border-black/10 bg-white shadow-[0_24px_60px_-24px_rgba(7,94,84,0.35)] lg:grid-cols-[360px_1fr]">
        {/* LEFT SIDEBAR: WhatsApp Header + Chats | Status | Blocked Tabs */}
        <aside
          className={`flex min-h-0 flex-col border-r border-black/10 bg-white ${
            selectedUserId ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* WhatsApp Teal Header */}
          <div className="shrink-0 bg-gradient-to-r from-[#008069] to-[#075E54] px-4 pt-3.5 pb-0 text-white">
            <div className="flex items-center justify-between gap-2 pb-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src={HOOR_LOGO_PATH}
                  alt="Admin"
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 shrink-0 rounded-full border border-white/60 object-cover"
                />
                <div className="min-w-0">
                  <h2 className="truncate text-base font-extrabold tracking-tight">
                    WhatsApp Support
                  </h2>
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-100">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        connected ? 'bg-[#25D366]' : 'bg-amber-300'
                      }`}
                    />
                    <span>{connected ? 'Live synced' : 'Connecting…'}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-no-morph="true"
                  onClick={() => {
                    setSidebarTab('status');
                    setStatusComposerOpen(true);
                  }}
                  title="Post new WhatsApp status"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
                >
                  <Plus className="h-4.5 w-4.5" />
                </button>
                <button
                  type="button"
                  data-no-morph="true"
                  onClick={handleToggleMute}
                  aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* 3 WhatsApp Tabs: Chats | Status | Blocked */}
            <div className="grid grid-cols-3 text-[11.5px] font-extrabold tracking-wide">
              <button
                type="button"
                data-no-morph="true"
                onClick={() => {
                  playChatTickSound();
                  setSidebarTab('chats');
                }}
                className={`relative flex min-h-[42px] items-center justify-center gap-1.5 transition ${
                  sidebarTab === 'chats' ? 'text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                <span>CHATS</span>
                {totalUnreadChats > 0 && (
                  <span className="inline-flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-white px-1 text-[10px] font-extrabold text-[#008069]">
                    {totalUnreadChats}
                  </span>
                )}
                {sidebarTab === 'chats' && (
                  <motion.span
                    layoutId="adminWaTabBar"
                    className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-white"
                  />
                )}
              </button>

              <button
                type="button"
                data-no-morph="true"
                onClick={() => {
                  playChatTickSound();
                  setSidebarTab('status');
                }}
                className={`relative flex min-h-[42px] items-center justify-center gap-1.5 transition ${
                  sidebarTab === 'status' ? 'text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                <span>STATUS</span>
                {statuses.length > 0 && (
                  <span className="inline-flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#25D366] px-1 text-[10px] font-extrabold text-white">
                    {statuses.length}
                  </span>
                )}
                {sidebarTab === 'status' && (
                  <motion.span
                    layoutId="adminWaTabBar"
                    className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-white"
                  />
                )}
              </button>

              <button
                type="button"
                data-no-morph="true"
                onClick={() => {
                  playChatTickSound();
                  setSidebarTab('blocked');
                }}
                className={`relative flex min-h-[42px] items-center justify-center gap-1.5 transition ${
                  sidebarTab === 'blocked' ? 'text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                <span>BLOCKED</span>
                {blockedThreads.length > 0 && (
                  <span className="inline-flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold text-white">
                    {blockedThreads.length}
                  </span>
                )}
                {sidebarTab === 'blocked' && (
                  <motion.span
                    layoutId="adminWaTabBar"
                    className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-white"
                  />
                )}
              </button>
            </div>
          </div>

          {/* LEFT BODY */}
          {sidebarTab === 'status' ? (
            /* ADMIN WHATSAPP STATUS MANAGER TAB */
            <div className="min-h-0 flex-1 overflow-y-auto bg-white">
              {/* My Status / Add Status Button */}
              <div className="border-b border-black/8 p-3.5">
                <button
                  type="button"
                  data-no-morph="true"
                  onClick={() => setStatusComposerOpen((o) => !o)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[#00A884]/25 bg-[#F0FBF7] p-3 text-left transition hover:bg-[#E2F7EF]"
                >
                  <div className="relative shrink-0">
                    <img
                      src={HOOR_LOGO_PATH}
                      alt="My Status"
                      referrerPolicy="no-referrer"
                      className="h-12 w-12 rounded-full border-2 border-[#00A884] object-cover"
                    />
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#00A884] text-white ring-2 ring-white">
                      <Plus className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-[#111B21]">Add New Status</p>
                    <p className="text-[11px] font-semibold text-[#008069]">
                      Post photo or text announcement for all users
                    </p>
                  </div>
                </button>

                <AnimatePresence>
                  {statusComposerOpen && (
                    <motion.form
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      onSubmit={(e) => void handlePostStatus(e)}
                      className="mt-3 space-y-2.5 overflow-hidden rounded-2xl border border-black/10 bg-[#F7F8FA] p-3"
                    >
                      {/* Photo vs Text Switch */}
                      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white p-1">
                        <button
                          type="button"
                          onClick={() => setStatusType('image')}
                          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-extrabold transition ${
                            statusType === 'image'
                              ? 'bg-[#008069] text-white'
                              : 'text-[#54656F] hover:text-[#111B21]'
                          }`}
                        >
                          <ImagePlus className="h-3.5 w-3.5" />
                          <span>Photo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setStatusType('text')}
                          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-extrabold transition ${
                            statusType === 'text'
                              ? 'bg-[#008069] text-white'
                              : 'text-[#54656F] hover:text-[#111B21]'
                          }`}
                        >
                          <Type className="h-3.5 w-3.5" />
                          <span>Text Story</span>
                        </button>
                      </div>

                      {statusType === 'image' ? (
                        <div>
                          <input
                            ref={statusFileRef}
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handlePickStatusPhoto(e)}
                            className="hidden"
                          />
                          {statusPreviewUrl ? (
                            <div className="relative overflow-hidden rounded-xl border border-black/10 bg-black/5">
                              <img
                                src={statusPreviewUrl}
                                alt="Status preview"
                                className="max-h-40 w-full object-cover"
                              />
                              {uploadingStatusPhoto && (
                                <div className="absolute inset-0 flex items-center justify-center bg-black/55 text-xs font-bold text-white">
                                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                                  Uploading…
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setStatusPreviewUrl(null);
                                  setStatusPhotoUrl(null);
                                  if (statusFileRef.current) statusFileRef.current.value = '';
                                }}
                                className="absolute right-2 top-2 rounded-full bg-black/65 p-1 text-white"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => statusFileRef.current?.click()}
                              className="flex h-24 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#00A884]/40 bg-white text-xs font-bold text-[#008069] hover:bg-[#E7FCEB]/40"
                            >
                              <ImagePlus className="h-6 w-6" />
                              <span>Select Status Photo</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {STATUS_BG_SWATCHES.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() => setStatusBgColor(hex)}
                                style={{ backgroundColor: hex }}
                                className={`h-6 w-6 rounded-full border-2 transition ${
                                  statusBgColor === hex ? 'scale-110 border-amber-300 ring-2 ring-[#008069]' : 'border-white'
                                }`}
                                aria-label={`Color ${hex}`}
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      <textarea
                        rows={2}
                        maxLength={700}
                        value={statusCaption}
                        onChange={(e) => setStatusCaption(e.target.value)}
                        placeholder={
                          statusType === 'image'
                            ? 'Optional caption for your photo…'
                            : 'Write your WhatsApp status announcement…'
                        }
                        className="w-full rounded-xl border border-black/12 bg-white px-3 py-2 text-xs font-medium text-[#111B21] outline-none focus:border-[#00A884]"
                      />

                      <div className="flex items-center justify-between gap-2">
                        <select
                          value={statusDurationHours}
                          onChange={(e) => setStatusDurationHours(Number(e.target.value))}
                          className="rounded-lg border border-black/12 bg-white px-2 py-1.5 text-[11px] font-bold text-[#111B21]"
                        >
                          <option value={24}>Expires in 24h</option>
                          <option value={48}>Expires in 48h</option>
                          <option value={168}>Expires in 7 days</option>
                        </select>

                        <button
                          type="submit"
                          disabled={postingStatus || uploadingStatusPhoto}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#00A884] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#008069] disabled:opacity-50"
                        >
                          {postingStatus && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          <span>Post Status</span>
                        </button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>

              {/* Active Posted Statuses */}
              <div className="divide-y divide-black/6">
                <div className="bg-[#F7F8FA] px-4 py-2 text-[11px] font-extrabold uppercase tracking-wide text-[#54656F]">
                  Active Statuses ({statuses.length})
                </div>

                {loadingStatuses ? (
                  <div className="p-4">
                    <LoadingSkeleton rows={3} />
                  </div>
                ) : statuses.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <CircleDot className="mx-auto mb-2 h-9 w-9 text-[#008069]/35" />
                    <p className="text-xs font-bold text-[#54656F]">
                      No active statuses. Tap &ldquo;Add New Status&rdquo; above to post!
                    </p>
                  </div>
                ) : (
                  statuses.map((st, idx) => (
                    <div
                      key={st.id}
                      className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#F5F6F6]"
                    >
                      <button
                        type="button"
                        data-no-morph="true"
                        onClick={() => {
                          setStatusViewerIdx(idx);
                          setStatusViewerOpen(true);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-[#25D366] p-0.5">
                          {st.media_type === 'image' && st.image_url ? (
                            <img
                              src={st.image_url}
                              alt="Status"
                              referrerPolicy="no-referrer"
                              className="h-full w-full rounded-full object-cover"
                            />
                          ) : (
                            <div
                              style={{ backgroundColor: st.bg_color || '#075E54' }}
                              className="flex h-full w-full items-center justify-center rounded-full text-xs font-extrabold text-white"
                            >
                              Aa
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-extrabold text-[#111B21]">
                            {st.caption || (st.media_type === 'image' ? 'Photo Status' : 'Text Story')}
                          </p>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] font-semibold text-[#54656F]">
                            <span className="inline-flex items-center gap-1 text-[#008069]">
                              <Eye className="h-3 w-3" />
                              {st.views_count || 0} views
                            </span>
                            <span>·</span>
                            <span>{formatWhatsAppTime(st.created_at)}</span>
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        data-no-morph="true"
                        onClick={() => void handleDeleteStatus(st.id)}
                        aria-label="Delete status"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            /* CHATS / BLOCKED THREAD LIST (Newest messages jump straight to top!) */
            <>
              <div className="shrink-0 space-y-2 border-b border-black/8 bg-white p-2.5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setSearch(searchInput.trim());
                  }}
                  className="flex items-center gap-1.5"
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#54656F]" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => {
                        setSearchInput(e.target.value);
                        if (!e.target.value.trim()) setSearch('');
                      }}
                      placeholder="Search or start new chat…"
                      className="h-9 w-full rounded-xl bg-[#F0F2F5] pl-8 pr-2.5 text-xs font-medium text-[#111B21] outline-none focus:ring-1 focus:ring-[#00A884]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-9 rounded-xl bg-[#008069] px-3 text-xs font-extrabold text-white hover:bg-[#075E54]"
                  >
                    Find
                  </button>
                </form>

                {sidebarTab === 'chats' && (
                  <div className="flex items-center gap-1.5 text-[11px] font-bold">
                    {(['all', 'unread', 'online'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        data-no-morph="true"
                        onClick={() => setChatFilter(f)}
                        className={`rounded-full px-3 py-1 capitalize transition ${
                          chatFilter === f
                            ? 'bg-[#E7FCEB] text-[#008069] ring-1 ring-[#00A884]/35'
                            : 'bg-[#F0F2F5] text-[#54656F] hover:bg-[#E5E7EB]'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="min-h-0 flex-1 divide-y divide-black/6 overflow-y-auto">
                {loadingThreads ? (
                  <div className="p-3">
                    <LoadingSkeleton rows={5} />
                  </div>
                ) : (sidebarTab === 'blocked' ? blockedThreads : filteredChatThreads).length === 0 ? (
                  <p className="p-8 text-center text-xs font-semibold text-[#54656F]">
                    {sidebarTab === 'blocked' ? 'No blocked users.' : 'No matching chats.'}
                  </p>
                ) : (
                  (sidebarTab === 'blocked' ? blockedThreads : filteredChatThreads).map((t) => {
                    const active = selectedUserId === t.user_id;
                    const isUserTyping = Boolean(typingUsers[t.user_id]);
                    return (
                      <motion.button
                        key={t.user_id}
                        layout="position"
                        type="button"
                        data-no-morph="true"
                        onClick={() => void openThread(t.user_id)}
                        className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition ${
                          active ? 'bg-[#E7FCEB]' : 'bg-white hover:bg-[#F5F6F6]'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <NftAvatar seed={t.avatar_seed} name={t.full_name} size={46} />
                          <span
                            className={`absolute bottom-0 right-0 h-3 w-3 rounded-full ring-2 ring-white ${
                              t.online ? 'bg-[#25D366]' : 'bg-slate-300'
                            }`}
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-[13.5px] font-extrabold text-[#111B21]">
                              {t.full_name}
                            </p>
                            <span
                              className={`shrink-0 tabular-nums text-[10.5px] font-semibold ${
                                t.unread_count > 0 ? 'text-[#00A884]' : 'text-[#667781]'
                              }`}
                            >
                              {t.last_message_at ? formatWhatsAppTime(t.last_message_at) : ''}
                            </span>
                          </div>

                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-1 items-center gap-1 text-xs text-[#54656F]">
                              {isUserTyping ? (
                                <span className="font-extrabold text-[#00A884]">typing…</span>
                              ) : t.last_message ? (
                                <>
                                  {t.last_sender_role === 'admin' && (
                                    <CheckCheck
                                      className={`h-3.5 w-3.5 shrink-0 ${
                                        t.last_is_read ? 'text-[#53BDEB]' : 'text-[#667781]'
                                      }`}
                                    />
                                  )}
                                  <span
                                    className={`truncate ${
                                      t.unread_count > 0 ? 'font-bold text-[#111B21]' : 'font-normal'
                                    }`}
                                  >
                                    {t.last_message}
                                  </span>
                                </>
                              ) : (
                                <span className="truncate text-[11px] text-[#8696A0]">
                                  {t.mobile} · {t.refer_code}
                                </span>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              {t.is_banned && (
                                <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9.5px] font-extrabold text-rose-700">
                                  Banned
                                </span>
                              )}
                              {t.is_chat_blocked && !t.is_banned && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-extrabold text-amber-800">
                                  Muted
                                </span>
                              )}
                              {t.unread_count > 0 && (
                                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#25D366] px-1.5 tabular-nums text-[10px] font-extrabold text-white">
                                  {t.unread_count}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </motion.button>
                    );
                  })
                )}
              </div>
            </>
          )}
        </aside>

        {/* RIGHT CONVERSATION CONSOLE */}
        <section
          className={`relative flex min-h-0 flex-col bg-[#EFEAE2] ${
            !selectedUserId ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {!selectedUserId || !selectedUser ? (
            <div className="flex flex-1 flex-col items-center justify-center bg-[#F0F2F5] p-8 text-center">
              <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-[#E7FCEB] text-[#008069] shadow-sm">
                <MessageCircle className="h-10 w-10" />
              </div>
              <p className="text-lg font-extrabold text-[#111B21]">HOOR-2027 WhatsApp Support</p>
              <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#54656F]">
                Select any user chat from the left list — every new chat automatically rises to the top. Post updates in the Status tab for all users!
              </p>
            </div>
          ) : (
            <>
              {/* WhatsApp Conversation Top Header */}
              <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-black/10 bg-[#F0F2F5] px-3.5 py-2.5 sm:px-4">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    data-no-morph="true"
                    onClick={() => {
                      setSelectedUserId(null);
                      setSelectedUser(null);
                      clearPendingPhoto();
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#111B21] shadow-xs lg:hidden"
                    aria-label="Back to user list"
                  >
                    <ArrowLeft className="h-4.5 w-4.5" />
                  </button>
                  <div className="relative shrink-0">
                    <NftAvatar seed={selectedUser.avatar_seed} name={selectedUser.full_name} size={42} />
                    <span
                      className={`absolute bottom-0 right-0 h-3 w-3 rounded-full ring-2 ring-white ${
                        selectedOnline ? 'bg-[#25D366]' : 'bg-slate-300'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-extrabold text-[#111B21]">
                        {selectedUser.full_name}
                      </p>
                      {selectedUser.is_banned && (
                        <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          Banned
                        </span>
                      )}
                      {selectedUser.is_chat_blocked && (
                        <span className="rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          Chat Blocked
                        </span>
                      )}
                    </div>
                    <p className="tabular-nums truncate text-[11px] font-semibold text-[#54656F]">
                      {typingUsers[selectedUser.id] ? (
                        <span className="font-extrabold text-[#00A884]">typing…</span>
                      ) : (
                        <>
                          {selectedUser.mobile} · {selectedUser.refer_code} ·{' '}
                          <span className={selectedOnline ? 'text-[#008069]' : 'text-[#667781]'}>
                            {selectedOnline ? 'online' : 'offline'}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {/* Admin Power Actions */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedUser.role !== 'admin' && (
                    <>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleToggleChatBlock()}
                        className={`inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-extrabold transition disabled:opacity-50 ${
                          selectedUser.is_chat_blocked
                            ? 'bg-[#00A884] text-white hover:bg-[#008069]'
                            : 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        }`}
                      >
                        <MessageSquareOff className="h-3.5 w-3.5" />
                        <span>{selectedUser.is_chat_blocked ? 'Unblock Chat' : 'Block Chat'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleToggleUserBan()}
                        className={`inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-extrabold transition disabled:opacity-50 ${
                          selectedUser.is_banned
                            ? 'bg-[#00A884] text-white hover:bg-[#008069]'
                            : 'border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                        }`}
                      >
                        {selectedUser.is_banned ? (
                          <>
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>Unblock User</span>
                          </>
                        ) : (
                          <>
                            <Ban className="h-3.5 w-3.5" />
                            <span>Block User</span>
                          </>
                        )}
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleLoginAsUser()}
                    className="hoor-btn-gold inline-flex min-h-[34px] items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold disabled:opacity-50"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Login as User</span>
                  </button>
                </div>
              </div>

              {/* Subtle WhatsApp Wallpaper Overlay */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.06]"
                style={{
                  backgroundImage:
                    'radial-gradient(#075E54 1px, transparent 1px), radial-gradient(#008069 1px, transparent 1px)',
                  backgroundSize: '28px 28px',
                  backgroundPosition: '0 0, 14px 14px',
                }}
              />

              {/* Scrollable Messages Stream */}
              <div className="relative z-10 min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4">
                {loadingMessages ? (
                  <LoadingSkeleton rows={3} />
                ) : messages.length === 0 ? (
                  <p className="mx-auto my-8 max-w-xs rounded-2xl bg-[#FFF5C4]/95 px-4 py-3 text-center text-xs font-semibold text-[#54656F] shadow-xs">
                    No chat messages with {selectedUser.full_name} yet. Send a text or photo below.
                  </p>
                ) : (
                  messages.map((m) => (
                    <ChatMessageBubble
                      key={m.id}
                      message={m}
                      isMine={m.sender_role === 'admin'}
                      senderLabel={m.sender_role === 'admin' ? undefined : selectedUser.full_name}
                      currentActorId={adminActorId || 1}
                      variant="admin"
                      onReact={handleReact}
                      onReply={(msg) => {
                        setReplyingTo(msg);
                        window.setTimeout(() => replyInputRef.current?.focus(), 60);
                      }}
                      notify={notify}
                    />
                  ))
                )}

                <AnimatePresence>
                  {typingUsers[selectedUser.id] && (
                    <TypingDotsBubble
                      label={`${selectedUser.full_name} is typing`}
                      tone="emerald"
                    />
                  )}
                </AnimatePresence>

                <div ref={listEndRef} />
              </div>

              {/* Quick Replies + Quote Preview + Photo Preview + Composer */}
              <div className="relative z-10 shrink-0 bg-[#F0F2F5]">
                {/* Quick Admin Canned Replies */}
                <div className="flex gap-1.5 overflow-x-auto border-t border-black/8 bg-white/80 px-3 py-1.5">
                  {ADMIN_QUICK_REPLIES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      data-no-morph="true"
                      onClick={() => {
                        setReplyText(preset);
                        replyInputRef.current?.focus();
                      }}
                      className="shrink-0 rounded-full border border-[#00A884]/25 bg-white px-2.5 py-1 text-[11px] font-bold text-[#008069] transition hover:bg-[#E7FCEB]"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                {/* Quoted Reply Bar */}
                <AnimatePresence>
                  {replyingTo && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden border-t border-black/8 bg-white px-3 py-2"
                    >
                      <div className="flex items-center gap-2 rounded-xl border-l-4 border-[#00A884] bg-[#F0F2F5] px-3 py-1.5">
                        <Reply className="h-4 w-4 shrink-0 text-[#008069]" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-extrabold text-[#008069]">
                            Replying to{' '}
                            {replyingTo.sender_role === 'admin' ? 'Admin' : selectedUser.full_name}
                          </p>
                          <p className="truncate text-xs text-[#54656F]">
                            {replyingTo.message || (replyingTo.image_url ? '📷 Photo' : '')}
                          </p>
                        </div>
                        <button
                          type="button"
                          data-no-morph="true"
                          onClick={() => setReplyingTo(null)}
                          className="rounded-full p-1 text-[#54656F] hover:bg-black/8"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Photo Attachment Preview */}
                <AnimatePresence>
                  {pendingPreviewUrl && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden border-t border-black/8 bg-white px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-black/10 bg-[#F0F2F5]">
                          <img
                            src={pendingPreviewUrl}
                            alt="Selected photo"
                            className="h-full w-full object-cover"
                          />
                          {uploadingPhoto && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                              <Loader2 className="h-4 w-4 animate-spin text-white" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-extrabold text-[#111B21]">
                            {uploadingPhoto ? 'Uploading photo…' : 'Photo ready to send'}
                          </p>
                          <p className="text-[11px] text-[#54656F]">Add a caption or tap Send</p>
                        </div>
                        <button
                          type="button"
                          data-no-morph="true"
                          onClick={clearPendingPhoto}
                          aria-label="Remove attached photo"
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-100 text-rose-600 hover:bg-rose-200"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Admin Reply Bar (Photo + Text ONLY — no voice button) */}
                <form
                  onSubmit={(e) => void handleSendReply(e)}
                  className="flex items-center gap-2 border-t border-black/8 p-2.5 sm:p-3"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handlePickPhoto(e)}
                    className="hidden"
                  />
                  <motion.button
                    type="button"
                    data-no-morph="true"
                    whileTap={{ scale: 0.9 }}
                    disabled={uploadingPhoto || sending}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Attach photo"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#54656F] shadow-xs transition hover:text-[#008069] disabled:opacity-50"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="h-5 w-5 animate-spin text-[#008069]" />
                    ) : (
                      <ImagePlus className="h-5 w-5" />
                    )}
                  </motion.button>

                  <input
                    ref={replyInputRef}
                    type="text"
                    value={replyText}
                    maxLength={1500}
                    onChange={(e) => {
                      setReplyText(e.target.value);
                      sendTyping(Boolean(e.target.value.trim()), selectedUser.id);
                    }}
                    placeholder={`Message ${selectedUser.full_name}…`}
                    className="h-11 min-w-0 flex-1 rounded-full border border-black/8 bg-white px-4 text-sm font-medium text-[#111B21] outline-none placeholder:text-[#667781] focus:border-[#00A884]"
                  />
                  <motion.button
                    type="submit"
                    data-no-morph="true"
                    whileTap={{ scale: 0.93 }}
                    disabled={!canSendReply}
                    className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#00A884] px-4 text-xs font-extrabold text-white shadow-md hover:bg-[#008069] disabled:opacity-45"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span className="hidden sm:inline">Send</span>
                  </motion.button>
                </form>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Admin Story Status Viewer + Viewers Drawer */}
      <WhatsAppStatusViewer
        open={statusViewerOpen}
        statuses={statuses}
        initialIndex={statusViewerIdx}
        siteName="HOOR-2027"
        siteLogoUrl={HOOR_LOGO_PATH}
        isAdmin
        onClose={() => setStatusViewerOpen(false)}
        onDeleteStatus={handleDeleteStatus}
      />
    </div>
  );
}
