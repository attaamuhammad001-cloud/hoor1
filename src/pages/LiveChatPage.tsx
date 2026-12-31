import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Ban,
  CheckCheck,
  CircleDot,
  Heart,
  Home,
  ImagePlus,
  Loader2,
  MessageCircle,
  MessageSquareText,
  Reply,
  Send,
  X,
} from 'lucide-react';
import { api, HOOR_LOGO_PATH, uploadChatPhoto } from '../lib/api';
import {
  playChatBlockedSound,
  playChatLikeSound,
  playChatOpenSound,
  playChatReactSound,
  playChatReceiveSound,
  playChatSendSound,
  playChatStatusSound,
  playChatTickSound,
} from '../lib/chatSounds';
import { useChatSocket } from '../lib/useChatSocket';
import type { ChatWsEvent } from '../lib/useChatSocket';
import type { AppRoute, ChatMessage, ChatStatusItem, PublicSettings, User } from '../types';
import {
  ChatMessageBubble,
  formatWhatsAppTime,
  TypingDotsBubble,
} from '../components/ChatMessageBubble';
import { WhatsAppStatusViewer } from '../components/WhatsAppStatusViewer';

export function LiveChatPage({
  user,
  settings,
  onNavigate,
  onUserUpdate,
  notify,
}: {
  user: User;
  settings: PublicSettings;
  onNavigate: (route: AppRoute) => void;
  onUserUpdate: (u: User) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [waTab, setWaTab] = useState<'chats' | 'status'>('chats');
  const [mobileView, setMobileView] = useState<'home' | 'chat'>('home');
  const mobileViewRef = useRef<'home' | 'chat'>('home');

  useEffect(() => {
    mobileViewRef.current = mobileView;
  }, [mobileView]);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [chatBlocked, setChatBlocked] = useState(Boolean(user.is_chat_blocked));
  const [adminTyping, setAdminTyping] = useState(false);

  const [pendingPhotoUrl, setPendingPhotoUrl] = useState<string | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);

  const [statuses, setStatuses] = useState<ChatStatusItem[]>([]);
  const [loadingStatuses, setLoadingStatuses] = useState(true);
  const [statusViewerOpen, setStatusViewerOpen] = useState(false);
  const [statusStartIndex, setStatusStartIndex] = useState(0);

  const [viewportBox, setViewportBox] = useState<{ top: number; height: number } | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setChatBlocked(Boolean(user.is_chat_blocked));
  }, [user.is_chat_blocked]);

  const scrollToBottom = useCallback((smooth = true) => {
    window.requestAnimationFrame(() => {
      listEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    });
  }, []);

  // Track visualViewport so composer lifts smoothly above the mobile keyboard
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    if (!vv) return;

    const syncViewport = () => {
      setViewportBox({ top: vv.offsetTop, height: vv.height });
      if (document.activeElement === inputRef.current) {
        window.setTimeout(() => scrollToBottom(false), 40);
      }
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
    };
  }, [scrollToBottom]);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl && pendingPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(pendingPreviewUrl);
      }
    };
  }, [pendingPreviewUrl]);

  const clearPendingPhoto = () => {
    if (pendingPreviewUrl && pendingPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(pendingPreviewUrl);
    }
    setPendingPreviewUrl(null);
    setPendingPhotoUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const loadMessages = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ messages: ChatMessage[]; is_chat_blocked: boolean }>('/api/chat/messages');
      setMessages(res.messages || []);
      setChatBlocked(Boolean(res.is_chat_blocked));
      scrollToBottom(false);
    } catch (err: any) {
      notify(err.message || 'Could not load live chat.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, scrollToBottom]);

  const loadStatuses = useCallback(async () => {
    try {
      const res = await api<{ statuses: ChatStatusItem[] }>('/api/chat/statuses');
      setStatuses(res.statuses || []);
    } catch {
      // ignore
    } finally {
      setLoadingStatuses(false);
    }
  }, []);

  useEffect(() => {
    playChatOpenSound();
    void loadMessages();
    void loadStatuses();
  }, [loadMessages, loadStatuses]);

  const handleWsEvent = useCallback(
    (evt: ChatWsEvent) => {
      if (evt.type === 'chat:connected') {
        if (typeof evt.is_chat_blocked === 'boolean') {
          setChatBlocked(evt.is_chat_blocked);
        }
        return;
      }

      if (evt.type === 'chat:status' && evt.userId === user.id) {
        if (typeof evt.is_chat_blocked === 'boolean') {
          setChatBlocked(evt.is_chat_blocked);
          onUserUpdate({ ...user, is_chat_blocked: evt.is_chat_blocked });
          if (evt.is_chat_blocked) {
            playChatBlockedSound();
            notify('Your live chat access has been blocked by the administrator.', 'error');
          } else {
            notify('Your live chat access has been restored.', 'success');
          }
        }
        return;
      }

      if (evt.type === 'chat:statuses_updated') {
        void loadStatuses();
        playChatStatusSound();
        return;
      }

      if (evt.type === 'chat:typing' && evt.sender_role === 'admin') {
        setAdminTyping(Boolean(evt.typing));
        if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
        if (evt.typing) {
          typingTimerRef.current = window.setTimeout(() => setAdminTyping(false), 3500);
          scrollToBottom(true);
        }
        return;
      }

      if (evt.type === 'chat:reaction' && evt.conversation_user_id === user.id) {
        setMessages((prev) =>
          prev.map((m) => (m.id === evt.messageId ? { ...m, reactions: evt.reactions } : m)),
        );
        return;
      }

      if (
        evt.type === 'chat:read' &&
        evt.conversation_user_id === user.id &&
        evt.reader_role === 'admin'
      ) {
        setMessages((prev) =>
          prev.map((m) =>
            m.sender_role === 'user' ? { ...m, is_read_by_admin: true } : m,
          ),
        );
        return;
      }

      if (evt.type === 'chat:message' && evt.message.conversation_user_id === user.id) {
        const msg = evt.message;
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        if (msg.sender_role === 'admin') {
          setAdminTyping(false);
          playChatReceiveSound();
          const isViewingChat =
            mobileViewRef.current === 'chat' ||
            (typeof window !== 'undefined' && window.innerWidth >= 1024);
          if (isViewingChat) {
            setMessages((prev) =>
              prev.map((m) => (m.id === msg.id ? { ...m, is_read_by_user: true } : m)),
            );
            void api('/api/chat/mark-read', { method: 'POST' }).catch(() => {});
          }
        }
        scrollToBottom(true);
      }
    },
    [loadStatuses, notify, onUserUpdate, scrollToBottom, user],
  );

  const { connected, sendTyping } = useChatSocket({
    enabled: Boolean(user.id),
    identityKey: `user-full-${user.id}-${user.role}`,
    onEvent: handleWsEvent,
  });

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
      if (err?.status === 403) setChatBlocked(true);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleReact = async (messageId: number, emoji: string) => {
    if (chatBlocked) return;
    const prevSnapshot = messages;
    setMessages((curr) =>
      curr.map((m) => {
        if (m.id !== messageId) return m;
        const nextReactions = { ...(m.reactions || {}) };
        const arr = nextReactions[emoji] || [];
        if (arr.includes(user.id)) {
          const filtered = arr.filter((id) => id !== user.id);
          if (filtered.length > 0) nextReactions[emoji] = filtered;
          else delete nextReactions[emoji];
        } else {
          nextReactions[emoji] = [...arr, user.id];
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

  const handleToggleStatusLike = async (statusId: number) => {
    const prevSnapshot = statuses;
    setStatuses((curr) =>
      curr.map((s) => {
        if (s.id !== statusId) return s;
        const nextLiked = !s.liked_by_me;
        const nextCount = Math.max(0, Number(s.likes_count || 0) + (nextLiked ? 1 : -1));
        return { ...s, liked_by_me: nextLiked, likes_count: nextCount };
      }),
    );
    playChatLikeSound();
    try {
      const res = await api<{ liked: boolean; likes_count: number }>(
        `/api/chat/statuses/${statusId}/like`,
        { method: 'POST' },
      );
      setStatuses((curr) =>
        curr.map((s) =>
          s.id === statusId ? { ...s, liked_by_me: res.liked, likes_count: res.likes_count } : s,
        ),
      );
    } catch (err: any) {
      setStatuses(prevSnapshot);
      notify(err.message || 'Could not update status like.', 'error');
    }
  };

  const handleReplyStatus = async (status: ChatStatusItem, text: string) => {
    if (chatBlocked) return;
    const clean = text.trim();
    if (!clean) return;
    try {
      const res = await api<{ message: ChatMessage }>('/api/chat/messages', {
        method: 'POST',
        body: JSON.stringify({
          message: clean,
          reply_status_id: status.id,
        }),
      });
      playChatSendSound();
      setMessages((prev) => {
        if (prev.some((m) => m.id === res.message.id)) return prev;
        return [...prev, res.message];
      });
      setWaTab('chats');
      setMobileView('chat');
      window.setTimeout(() => {
        scrollToBottom(true);
        inputRef.current?.focus();
      }, 120);
      notify('Status reply sent to Support Chat!', 'success');
    } catch (err: any) {
      playChatBlockedSound();
      notify(err.message || 'Could not send status reply.', 'error');
      if (err?.status === 403) setChatBlocked(true);
    }
  };

  const sendDirectMessage = async (
    textVal: string,
    photoVal: string | null,
    replyMsg: ChatMessage | null,
  ) => {
    if (sending || uploadingPhoto || chatBlocked) return;
    const text = textVal.trim();
    if (!text && !photoVal) return;
    setSending(true);
    sendTyping(false);
    try {
      const res = await api<{ message: ChatMessage }>('/api/chat/messages', {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          image_url: photoVal || undefined,
          reply_to_id: replyMsg?.id || undefined,
        }),
      });
      setDraft('');
      setReplyingTo(null);
      clearPendingPhoto();
      playChatSendSound();
      setMessages((prev) => {
        if (prev.some((m) => m.id === res.message.id)) return prev;
        return [...prev, res.message];
      });
      scrollToBottom(true);
    } catch (err: any) {
      playChatBlockedSound();
      notify(err.message || 'Could not send message.', 'error');
      if (err?.status === 403) setChatBlocked(true);
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    await sendDirectMessage(draft, pendingPhotoUrl, replyingTo);
  };

  const openChatThread = () => {
    playChatTickSound();
    setMobileView('chat');
    setMessages((prev) =>
      prev.map((m) =>
        m.sender_role === 'admin' && !m.is_read_by_user ? { ...m, is_read_by_user: true } : m,
      ),
    );
    window.setTimeout(() => scrollToBottom(false), 60);
    void api('/api/chat/mark-read', { method: 'POST' }).catch(() => {});
  };

  const openStatusAt = (idx = 0) => {
    if (statuses.length === 0) return;
    setStatusStartIndex(idx);
    setStatusViewerOpen(true);
  };

  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null;
  const unseenStatusesCount = statuses.filter((s) => !s.viewed_by_me).length;
  const unreadAdminMsgsCount = messages.filter(
    (m) => m.sender_role === 'admin' && !m.is_read_by_user,
  ).length;
  const canSend = !sending && !uploadingPhoto && (Boolean(draft.trim()) || Boolean(pendingPhotoUrl));

  return (
    <div
      style={
        viewportBox
          ? { top: `${viewportBox.top}px`, height: `${viewportBox.height}px` }
          : undefined
      }
      className="fixed inset-x-0 top-0 z-[130] flex h-[100dvh] w-full max-w-[100vw] flex-col overflow-hidden bg-[#EFEAE2]"
    >
      {/* Full-Page Responsive Messenger Shell */}
      <div className="mx-auto flex min-h-0 min-w-0 w-full max-w-[1440px] flex-1 overflow-hidden bg-white shadow-2xl lg:my-3 lg:rounded-3xl lg:border lg:border-black/10">
        {/* LEFT PANE: Chats | Status Tabs */}
        <aside
          className={`flex min-w-0 w-full flex-col border-r border-black/10 bg-white lg:w-[370px] lg:shrink-0 ${
            mobileView === 'chat' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Deep Teal Header (Zero third-party brand word) */}
          <div className="shrink-0 bg-gradient-to-r from-[#008069] to-[#075E54] px-3.5 pt-3 pb-0 text-white">
            <div className="flex items-center justify-between gap-2 pb-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  data-no-morph="true"
                  onClick={() => onNavigate('dashboard')}
                  aria-label="Back to Dashboard"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/22"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div className="min-w-0">
                  <h1 className="truncate text-base font-extrabold tracking-tight">
                    {settings.site_name} Live Support
                  </h1>
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-100">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        connected ? 'bg-[#25D366]' : 'bg-amber-300'
                      }`}
                    />
                    <span>{connected ? 'Live connected' : 'Connecting…'}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-no-morph="true"
                onClick={() => onNavigate('dashboard')}
                aria-label="Home"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/22"
              >
                <Home className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Tab Bar: CHATS | STATUS */}
            <div className="grid grid-cols-2 text-xs font-extrabold tracking-wide">
              <button
                type="button"
                data-no-morph="true"
                onClick={() => {
                  playChatTickSound();
                  setWaTab('chats');
                }}
                className={`relative flex min-h-[44px] items-center justify-center gap-1.5 transition ${
                  waTab === 'chats' ? 'text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                <MessageSquareText className="h-4 w-4" />
                <span>CHATS</span>
                {unreadAdminMsgsCount > 0 && (
                  <span className="inline-flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-white px-1 text-[10px] font-extrabold text-[#008069]">
                    {unreadAdminMsgsCount}
                  </span>
                )}
                {waTab === 'chats' && (
                  <motion.span
                    layoutId="userWaTabBar"
                    className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-white"
                  />
                )}
              </button>

              <button
                type="button"
                data-no-morph="true"
                onClick={() => {
                  playChatTickSound();
                  setWaTab('status');
                }}
                className={`relative flex min-h-[44px] items-center justify-center gap-1.5 transition ${
                  waTab === 'status' ? 'text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                <CircleDot className="h-4 w-4" />
                <span>STATUS</span>
                {unseenStatusesCount > 0 && (
                  <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#25D366] ring-2 ring-white" />
                )}
                {waTab === 'status' && (
                  <motion.span
                    layoutId="userWaTabBar"
                    className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-white"
                  />
                )}
              </button>
            </div>
          </div>

          {/* Left Pane Body */}
          <div className="relative min-h-0 flex-1 overflow-y-auto bg-white">
            {waTab === 'chats' ? (
              /* CHATS TAB: Clean Messenger Chat List Only */
              <div className="divide-y divide-black/6">
                <button
                  type="button"
                  data-no-morph="true"
                  onClick={openChatThread}
                  className="flex w-full items-center gap-3 bg-[#E7FCEB]/45 px-4 py-4 text-left transition hover:bg-[#F5F6F6]"
                >
                  <div className="relative shrink-0">
                    <div
                      className={`rounded-full p-[2px] ${
                        statuses.length > 0
                          ? unseenStatusesCount > 0
                            ? 'bg-[#25D366]'
                            : 'bg-slate-300'
                          : 'bg-transparent'
                      }`}
                    >
                      <img
                        src={settings.site_logo_url || HOOR_LOGO_PATH}
                        alt="Support Admin"
                        referrerPolicy="no-referrer"
                        className="h-13 w-13 rounded-full border-2 border-white object-cover shadow-xs"
                      />
                    </div>
                    <span className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full bg-[#25D366] ring-2 ring-white" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[14.5px] font-extrabold text-[#111B21]">
                        {settings.site_name} Support Admin
                      </p>
                      <span
                        className={`shrink-0 tabular-nums text-[11px] font-semibold ${
                          unreadAdminMsgsCount > 0 ? 'text-[#00A884]' : 'text-[#667781]'
                        }`}
                      >
                        {lastMessage ? formatWhatsAppTime(lastMessage.created_at) : 'Online'}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-1 text-xs font-medium text-[#54656F]">
                        {adminTyping ? (
                          <span className="font-extrabold text-[#00A884]">typing…</span>
                        ) : lastMessage ? (
                          <>
                            {lastMessage.sender_role === 'user' && (
                              <CheckCheck
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  lastMessage.is_read_by_admin
                                    ? 'text-[#53BDEB]'
                                    : 'text-[#667781]'
                                }`}
                              />
                            )}
                            <span className="truncate">
                              {lastMessage.message || (lastMessage.image_url ? 'Photo' : '')}
                            </span>
                          </>
                        ) : (
                          <span className="truncate">Tap to open live support chat</span>
                        )}
                      </div>

                      {unreadAdminMsgsCount > 0 && (
                        <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#25D366] px-1.5 tabular-nums text-[10.5px] font-extrabold text-white">
                          {unreadAdminMsgsCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              </div>
            ) : (
              /* STATUS TAB: Rich Stories List with Like & Reply */
              <div className="divide-y divide-black/6">
                <div className="flex items-center justify-between bg-[#F7F8FA] px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-[#54656F]">
                  <span>Recent Updates</span>
                  {statuses.length > 0 && (
                    <span className="text-[#008069]">{statuses.length} active</span>
                  )}
                </div>

                {loadingStatuses ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-xs font-bold text-[#54656F]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#008069]" />
                    <span>Loading statuses…</span>
                  </div>
                ) : statuses.length === 0 ? (
                  <div className="px-6 py-14 text-center">
                    <CircleDot className="mx-auto mb-2.5 h-10 w-10 text-[#008069]/35" />
                    <p className="text-sm font-extrabold text-[#111B21]">No active statuses</p>
                    <p className="mt-1 text-xs text-[#667781]">
                      Announcements and offers posted by {settings.site_name} Admin will appear here.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Summary Official Ring Row */}
                    <button
                      type="button"
                      data-no-morph="true"
                      onClick={() => openStatusAt(0)}
                      className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-[#F5F6F6]"
                    >
                      <div
                        className={`rounded-full p-[3px] ${
                          unseenStatusesCount > 0
                            ? 'bg-gradient-to-tr from-[#25D366] via-[#00A884] to-emerald-400'
                            : 'bg-slate-300'
                        }`}
                      >
                        <img
                          src={settings.site_logo_url || HOOR_LOGO_PATH}
                          alt={settings.site_name}
                          referrerPolicy="no-referrer"
                          className="h-13 w-13 rounded-full border-2 border-white object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-extrabold text-[#111B21]">
                          {settings.site_name} Official
                        </p>
                        <p className="text-xs font-medium text-[#54656F]">
                          {statuses.length} update{statuses.length > 1 ? 's' : ''} ·{' '}
                          {unseenStatusesCount > 0
                            ? `${unseenStatusesCount} new`
                            : 'All viewed'}
                        </p>
                      </div>
                      <span className="rounded-xl bg-[#E7FCEB] px-3 py-1.5 text-xs font-extrabold text-[#008069]">
                        View All
                      </span>
                    </button>

                    {/* Individual Interactive Status Rows with Quick Like + Reply */}
                    {statuses.map((st, idx) => (
                      <div
                        key={st.id}
                        className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#F5F6F6]"
                      >
                        <button
                          type="button"
                          data-no-morph="true"
                          onClick={() => openStatusAt(idx)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <div
                            className={`h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 p-0.5 ${
                              st.viewed_by_me ? 'border-slate-300' : 'border-[#25D366]'
                            }`}
                          >
                            {st.media_type === 'image' && st.image_url ? (
                              <img
                                src={st.image_url}
                                alt="Status preview"
                                referrerPolicy="no-referrer"
                                className="h-full w-full rounded-full object-cover"
                              />
                            ) : (
                              <div
                                style={{ backgroundColor: st.bg_color || '#075E54' }}
                                className="flex h-full w-full items-center justify-center rounded-full text-[11px] font-extrabold text-white"
                              >
                                Aa
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-extrabold text-[#111B21]">
                              {st.caption || (st.media_type === 'image' ? 'Photo Status' : 'Text Update')}
                            </p>
                            <p className="mt-0.5 text-[11px] font-medium text-[#667781]">
                              {formatWhatsAppTime(st.created_at)} ·{' '}
                              {st.viewed_by_me ? 'Viewed' : 'New'}
                            </p>
                          </div>
                        </button>

                        {/* Quick Like Status Button */}
                        <motion.button
                          type="button"
                          data-no-morph="true"
                          whileTap={{ scale: 0.85 }}
                          onClick={() => void handleToggleStatusLike(st.id)}
                          aria-label={st.liked_by_me ? 'Unlike status' : 'Like status'}
                          className={`inline-flex h-9 items-center gap-1 rounded-full border px-2.5 text-[11px] font-extrabold transition ${
                            st.liked_by_me
                              ? 'border-rose-300 bg-rose-50 text-rose-600'
                              : 'border-black/10 bg-[#F7F8FA] text-[#54656F] hover:text-rose-600'
                          }`}
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${
                              st.liked_by_me ? 'fill-rose-500 text-rose-500' : ''
                            }`}
                          />
                          <span className="tabular-nums">{st.likes_count || 0}</span>
                        </motion.button>

                        {/* Quick Reply-to-Status Button */}
                        <button
                          type="button"
                          data-no-morph="true"
                          onClick={() => openStatusAt(idx)}
                          aria-label="Reply to status"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#00A884]/25 bg-[#E7FCEB] text-[#008069] hover:bg-[#D9FDD3]"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}

            {/* Mobile Quick Open Chat FAB */}
            <motion.button
              type="button"
              data-no-morph="true"
              whileTap={{ scale: 0.92 }}
              onClick={openChatThread}
              aria-label="Open Support Chat"
              className="fixed bottom-5 right-5 z-20 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#00A884] text-white shadow-xl lg:hidden"
            >
              <MessageCircle className="h-6 w-6" />
            </motion.button>
          </div>
        </aside>

        {/* RIGHT PANE: Authentic WhatsApp-Style Chat Window with Doodle Wallpaper */}
        <section
          className={`hoor-chat-doodle relative flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-x-hidden ${
            mobileView === 'home' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Chat Conversation Header */}
          <div className="relative z-10 flex w-full min-w-0 shrink-0 items-center justify-between gap-2 overflow-hidden bg-gradient-to-r from-[#008069] to-[#075E54] px-2.5 py-2.5 text-white shadow-sm sm:px-4">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                data-no-morph="true"
                onClick={() => setMobileView('home')}
                aria-label="Back to Chats and Status"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/22"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>

              <button
                type="button"
                data-no-morph="true"
                onClick={() => {
                  if (statuses.length > 0) openStatusAt(0);
                }}
                className="relative shrink-0"
              >
                <div
                  className={`rounded-full p-[2px] ${
                    statuses.length > 0
                      ? unseenStatusesCount > 0
                        ? 'bg-[#25D366]'
                        : 'bg-white/40'
                      : 'bg-transparent'
                  }`}
                >
                  <img
                    src={settings.site_logo_url || HOOR_LOGO_PATH}
                    alt={settings.site_name}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 rounded-full border border-white/80 object-cover"
                  />
                </div>
                <span
                  className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-[#075E54] ${
                    connected ? 'bg-[#25D366]' : 'bg-amber-300'
                  }`}
                />
              </button>

              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-white">
                  {settings.site_name} Support Admin
                </p>
                <p className="truncate text-[11px] font-semibold text-emerald-100">
                  {adminTyping
                    ? 'typing…'
                    : connected
                      ? 'online · Hold message to react, reply or copy'
                      : 'reconnecting…'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {statuses.length > 0 && (
                <button
                  type="button"
                  data-no-morph="true"
                  onClick={() => openStatusAt(0)}
                  className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white/15 px-2.5 text-[11px] font-extrabold text-white transition hover:bg-white/25"
                >
                  <CircleDot className="h-3.5 w-3.5 shrink-0 text-[#25D366]" />
                  <span>{statuses.length}</span>
                  <span className="hidden sm:inline">Status</span>
                </button>
              )}
              <button
                type="button"
                data-no-morph="true"
                onClick={() => onNavigate('dashboard')}
                aria-label="Exit Live Chat"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/22"
              >
                <Home className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Messages Stream */}
          <div className="relative z-10 min-h-0 w-full flex-1 space-y-2.5 overflow-y-auto overflow-x-hidden overscroll-contain px-2.5 py-4 sm:px-6">
            {loading ? (
              <div className="flex flex-col items-center justify-center gap-2 py-14 text-xs font-bold text-[#54656F]">
                <Loader2 className="h-5 w-5 animate-spin text-[#008069]" />
                <span>Loading messages…</span>
              </div>
            ) : messages.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className="mx-auto my-6 max-w-sm rounded-2xl border border-black/8 bg-[#FFF5C4]/95 p-4 text-center shadow-xs"
              >
                <p className="text-xs font-extrabold text-[#54656F]">
                  Assalam-o-Alaikum, {user.full_name}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#54656F]">
                  Send a text message or photo below to chat directly with {settings.site_name} Support Admin. Hold any message to react, reply, copy, or share.
                </p>
              </motion.div>
            ) : (
              messages.map((m) => (
                <ChatMessageBubble
                  key={m.id}
                  message={m}
                  isMine={m.sender_role === 'user'}
                  senderLabel={m.sender_role === 'admin' ? `${settings.site_name} Admin` : undefined}
                  currentActorId={user.id}
                  variant="user"
                  onReact={handleReact}
                  onReply={(msg) => {
                    setReplyingTo(msg);
                    window.setTimeout(() => inputRef.current?.focus(), 60);
                  }}
                  notify={notify}
                />
              ))
            )}

            <AnimatePresence>
              {adminTyping && <TypingDotsBubble label="Admin is typing" tone="emerald" />}
            </AnimatePresence>

            <div ref={listEndRef} />
          </div>

          {/* Chat Blocked Banner OR Reply Quote + Photo Preview + Composer */}
          {chatBlocked ? (
            <div className="relative z-10 shrink-0 border-t border-rose-200 bg-rose-50 px-4 py-3.5 text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-rose-700">
                <Ban className="h-4 w-4 shrink-0" />
                <span>Live chat blocked by Administrator</span>
              </div>
              <p className="mt-0.5 text-[11px] font-medium text-rose-600" dir="rtl">
                ایڈمن کی طرف سے آپ کی لائیو چیٹ بند کر دی گئی ہے۔
              </p>
            </div>
          ) : (
            <div className="relative z-10 shrink-0 bg-[#F0F2F5]">
              {/* Reply Quote Bar */}
              <AnimatePresence>
                {replyingTo && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden border-t border-black/8 bg-white px-3 py-2"
                  >
                    <div className="flex items-center gap-2 rounded-xl border border-black/10 bg-[#F0F2F5] px-3 py-1.5">
                      <span className="h-7 w-1 shrink-0 rounded-full bg-[#00A884]" />
                      <Reply className="h-4 w-4 shrink-0 text-[#008069]" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-extrabold text-[#008069]">
                          Replying to {replyingTo.sender_role === 'admin' ? 'Admin' : 'Yourself'}
                        </p>
                        <p className="truncate text-xs text-[#54656F]">
                          {replyingTo.message || (replyingTo.image_url ? 'Photo' : '')}
                        </p>
                      </div>
                      <button
                        type="button"
                        data-no-morph="true"
                        onClick={() => setReplyingTo(null)}
                        aria-label="Cancel reply"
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

              {/* Composer Bar (Photo + Text ONLY — no voice button) */}
              <form
                onSubmit={(e) => void handleSend(e)}
                className="flex w-full min-w-0 items-center gap-2 border-t border-black/8 px-2.5 py-2.5 sm:px-4"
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
                  ref={inputRef}
                  type="text"
                  value={draft}
                  maxLength={1500}
                  onFocus={() => {
                    window.setTimeout(() => scrollToBottom(true), 120);
                  }}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    sendTyping(Boolean(e.target.value.trim()));
                  }}
                  placeholder="Message"
                  className="h-11 min-w-0 flex-1 rounded-full border border-black/8 bg-white px-4 text-sm font-medium text-[#111B21] outline-none placeholder:text-[#667781] focus:border-[#00A884]"
                />

                <motion.button
                  type="submit"
                  data-no-morph="true"
                  whileTap={{ scale: 0.88 }}
                  disabled={!canSend}
                  aria-label="Send message"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-white shadow-md transition hover:bg-[#008069] disabled:opacity-45"
                >
                  {sending ? (
                    <Loader2 className="h-4.5 w-4.5 animate-spin" />
                  ) : (
                    <Send className="h-4.5 w-4.5" />
                  )}
                </motion.button>
              </form>
            </div>
          )}
        </section>
      </div>

      {/* Full-Screen Story Status Viewer with Like & Reply-to-Status */}
      <WhatsAppStatusViewer
        open={statusViewerOpen}
        statuses={statuses}
        initialIndex={statusStartIndex}
        siteName={settings.site_name}
        siteLogoUrl={settings.site_logo_url}
        chatBlocked={chatBlocked}
        onClose={() => setStatusViewerOpen(false)}
        onViewed={(sid) => {
          setStatuses((prev) =>
            prev.map((s) => (s.id === sid ? { ...s, viewed_by_me: true } : s)),
          );
        }}
        onToggleLike={handleToggleStatusLike}
        onReplyStatus={handleReplyStatus}
      />
    </div>
  );
}
