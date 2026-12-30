import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Ban,
  ImagePlus,
  Loader2,
  LogIn,
  MessageCircle,
  MessageSquareOff,
  Search,
  Send,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api, uploadChatPhoto } from '../../lib/api';
import {
  isChatMuted,
  playChatBlockedSound,
  playChatReactSound,
  playChatReceiveSound,
  playChatSendSound,
  setChatMuted,
} from '../../lib/chatSounds';
import { useChatSocket } from '../../lib/useChatSocket';
import type { ChatWsEvent } from '../../lib/useChatSocket';
import type { ChatMessage, ChatThreadSummary, User } from '../../types';
import { ChatMessageBubble, TypingDotsBubble } from '../../components/ChatMessageBubble';
import { NftAvatar } from '../../components/NftAvatar';
import { LoadingSkeleton } from '../../components/UI';

export function AdminLiveChatTab({
  notify,
  onLoginAs,
  onPendingChange,
}: {
  notify: (msg: string, type?: 'success' | 'error') => void;
  onLoginAs: (userId: number) => Promise<void>;
  onPendingChange?: () => void;
}) {
  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  const [adminActorId, setAdminActorId] = useState(0);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedOnline, setSelectedOnline] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingPhotoUrl, setPendingPhotoUrl] = useState<string | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [busyAction, setBusyAction] = useState<'ban' | 'chat-block' | 'login-as' | null>(null);
  const [userTyping, setUserTyping] = useState(false);
  const [muted, setMuted] = useState(() => isChatMuted());

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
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
    };
  }, [pendingPreviewUrl]);

  const clearPendingPhoto = () => {
    if (pendingPreviewUrl && pendingPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(pendingPreviewUrl);
    }
    setPendingPreviewUrl(null);
    setPendingPhotoUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const loadThreads = useCallback(
    async (q = search) => {
      try {
        const res = await api<{ threads: ChatThreadSummary[] }>(
          `/api/admin/chat/threads?search=${encodeURIComponent(q)}`,
        );
        setThreads(res.threads || []);
      } catch (err: any) {
        notify(err.message || 'Failed to load chat threads.', 'error');
      } finally {
        setLoadingThreads(false);
      }
    },
    [notify, search],
  );

  const openThread = useCallback(
    async (userId: number) => {
      setSelectedUserId(userId);
      setLoadingMessages(true);
      setUserTyping(false);
      try {
        const res = await api<{ user: User; online: boolean; messages: ChatMessage[] }>(
          `/api/admin/chat/threads/${userId}`,
        );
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
  }, [loadThreads, search]);

  const handleWsEvent = useCallback(
    (evt: ChatWsEvent) => {
      if (evt.type === 'chat:connected') {
        if (evt.userId) setAdminActorId(evt.userId);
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

      if (evt.type === 'chat:typing' && evt.sender_role === 'user') {
        if (evt.userId && selectedIdRef.current === evt.userId) {
          setUserTyping(Boolean(evt.typing));
          if (evt.typing) scrollToBottom(true);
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

        if (activeTarget === msg.conversation_user_id) {
          setUserTyping(false);
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            return [...prev, msg];
          });
          scrollToBottom(true);
          if (msg.sender_role === 'user') {
            void api(`/api/admin/chat/threads/${msg.conversation_user_id}`).catch(() => {});
          }
        }
        void loadThreads(search);
        onPendingChange?.();
      }
    },
    [loadThreads, onPendingChange, scrollToBottom, search],
  );

  const { connected, sendTyping } = useChatSocket({
    enabled: true,
    identityKey: 'admin-live-chat',
    onEvent: handleWsEvent,
  });

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setChatMuted(next);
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

  const handleReact = async (messageId: number, emoji: string) => {
    try {
      const res = await api<{ reactions: Record<string, number[]> }>(
        `/api/chat/messages/${messageId}/react`,
        {
          method: 'POST',
          body: JSON.stringify({ emoji }),
        },
      );
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions: res.reactions } : m)),
      );
      playChatReactSound();
    } catch (err: any) {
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
          }),
        },
      );
      setReplyText('');
      clearPendingPhoto();
      playChatSendSound();
      setMessages((prev) => {
        if (prev.some((m) => m.id === res.message.id)) return prev;
        return [...prev, res.message];
      });
      scrollToBottom(true);
      void loadThreads(search);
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

  const canSendReply =
    !sending && !uploadingPhoto && (Boolean(replyText.trim()) || Boolean(pendingPhotoUrl));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-extrabold text-[#0A1F44]">Live Support Chat</h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                connected ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-600' : 'bg-amber-500'}`}
              />
              {connected ? 'Live' : 'Connecting'}
            </span>
          </div>
          <p className="text-xs text-[#4C6488]">
            Send text or photos, hold messages to react/copy/share, block chat or ban users
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleMute}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#0B409C]/15 bg-white px-3 text-xs font-extrabold text-[#0A1F44] shadow-sm transition hover:border-emerald-500"
        >
          {muted ? (
            <VolumeX className="h-4 w-4 text-rose-600" />
          ) : (
            <Volume2 className="h-4 w-4 text-emerald-600" />
          )}
          <span>{muted ? 'Sounds Muted' : 'Sounds On'}</span>
        </button>
      </div>

      <div className="hoor-glass grid min-h-[560px] overflow-hidden rounded-3xl lg:grid-cols-[320px_1fr]">
        {/* Left Thread List */}
        <aside
          className={`flex flex-col border-b border-[#0B409C]/10 bg-white/75 lg:border-b-0 lg:border-r ${
            selectedUserId ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(searchInput.trim());
            }}
            className="flex gap-1.5 border-b border-[#0B409C]/10 p-3"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#546E94]" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (!e.target.value.trim()) setSearch('');
                }}
                placeholder="Search user, phone…"
                className="hoor-input h-9 w-full rounded-xl pl-8 pr-2.5 text-xs"
              />
            </div>
            <button
              type="submit"
              className="hoor-btn-royal rounded-xl px-3 text-xs font-extrabold"
            >
              Find
            </button>
          </form>

          <div className="max-h-[520px] flex-1 space-y-1 overflow-y-auto p-2">
            {loadingThreads ? (
              <LoadingSkeleton rows={4} />
            ) : threads.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#546E94]">No users found.</p>
            ) : (
              threads.map((t) => {
                const active = selectedUserId === t.user_id;
                return (
                  <button
                    key={t.user_id}
                    type="button"
                    data-no-morph="true"
                    onClick={() => void openThread(t.user_id)}
                    className={`flex w-full items-center gap-2.5 rounded-2xl p-2.5 text-left transition ${
                      active
                        ? 'bg-gradient-to-r from-[#00A859] to-[#0B409C] text-white shadow-md'
                        : 'text-[#0A1F44] hover:bg-[#EEF5FE]'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <NftAvatar seed={t.avatar_seed} name={t.full_name} size={42} />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white ${
                          t.online ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="truncate text-xs font-extrabold">{t.full_name}</p>
                        {t.unread_count > 0 && (
                          <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-rose-600 px-1.5 tabular-nums text-[10px] font-extrabold text-white">
                            {t.unread_count}
                          </span>
                        )}
                      </div>
                      <p
                        className={`truncate tabular-nums text-[10.5px] font-semibold ${
                          active ? 'text-sky-100' : 'text-[#546E94]'
                        }`}
                      >
                        {t.mobile}
                        {t.is_banned ? ' · Banned' : t.is_chat_blocked ? ' · Chat Blocked' : ''}
                      </p>
                      <p
                        className={`mt-0.5 truncate text-[11px] ${
                          active ? 'text-white/90' : 'text-[#4C6488]'
                        }`}
                      >
                        {t.last_message
                          ? `${t.last_sender_role === 'admin' ? 'You: ' : ''}${t.last_message}`
                          : 'No messages yet'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Conversation Console */}
        <section
          className={`flex flex-col bg-[#F5F9FF] ${
            !selectedUserId ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {!selectedUserId || !selectedUser ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <MessageCircle className="mb-3 h-12 w-12 text-[#0B409C]/35" />
              <p className="text-base font-extrabold text-[#0A1F44]">Select a User Conversation</p>
              <p className="mt-1 max-w-xs text-xs text-[#546E94]">
                Choose any user from the left list to chat live with photos and reactions, block chat, ban account, or log in as that user.
              </p>
            </div>
          ) : (
            <>
              {/* Conversation Header + Quick Admin Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0B409C]/10 bg-white px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    data-no-morph="true"
                    onClick={() => {
                      setSelectedUserId(null);
                      setSelectedUser(null);
                      clearPendingPhoto();
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#0B409C]/15 bg-[#F4F8FD] text-[#0A1F44] lg:hidden"
                    aria-label="Back to user list"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="relative shrink-0">
                    <NftAvatar seed={selectedUser.avatar_seed} name={selectedUser.full_name} size={42} />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white ${
                        selectedOnline ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-extrabold text-[#0A1F44]">
                        {selectedUser.full_name}
                      </p>
                      {selectedUser.is_banned && (
                        <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          Banned
                        </span>
                      )}
                      {selectedUser.is_chat_blocked && (
                        <span className="rounded-md bg-amber-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          Chat Blocked
                        </span>
                      )}
                    </div>
                    <p className="tabular-nums text-[11px] font-semibold text-[#546E94]">
                      {selectedUser.mobile} · {selectedUser.refer_code} ·{' '}
                      <span className={selectedOnline ? 'text-emerald-700' : 'text-[#546E94]'}>
                        {selectedOnline ? 'Online now' : 'Offline'}
                      </span>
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
                        className={`inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-extrabold transition disabled:opacity-50 ${
                          selectedUser.is_chat_blocked
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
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
                        className={`inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-extrabold transition disabled:opacity-50 ${
                          selectedUser.is_banned
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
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
                    className="hoor-btn-gold inline-flex min-h-[36px] items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold disabled:opacity-50"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Login as User</span>
                  </button>
                </div>
              </div>

              {/* Messages List */}
              <div className="max-h-[430px] flex-1 space-y-2.5 overflow-y-auto p-4">
                {loadingMessages ? (
                  <LoadingSkeleton rows={3} />
                ) : messages.length === 0 ? (
                  <p className="py-12 text-center text-xs font-semibold text-[#546E94]">
                    No chat messages with {selectedUser.full_name} yet. Send a text or photo below.
                  </p>
                ) : (
                  messages.map((m) => (
                    <ChatMessageBubble
                      key={m.id}
                      message={m}
                      isMine={m.sender_role === 'admin'}
                      senderLabel={m.sender_role === 'admin' ? 'Admin' : selectedUser.full_name}
                      currentActorId={adminActorId}
                      variant="admin"
                      onReact={handleReact}
                      notify={notify}
                    />
                  ))
                )}

                <AnimatePresence>
                  {userTyping && (
                    <TypingDotsBubble
                      label={`${selectedUser.full_name} is typing`}
                      tone="emerald"
                    />
                  )}
                </AnimatePresence>

                <div ref={listEndRef} />
              </div>

              {/* Photo Attachment Preview + Admin Reply Bar */}
              <div className="border-t border-[#0B409C]/10 bg-white">
                <AnimatePresence>
                  {pendingPreviewUrl && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden border-b border-[#0B409C]/10 bg-[#F4F8FF] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#0B409C]/20 bg-white shadow-xs">
                          <img
                            src={pendingPreviewUrl}
                            alt="Selected photo"
                            className="h-full w-full object-cover"
                          />
                          {uploadingPhoto && (
                            <div className="absolute inset-0 flex items-center justify-center bg-[#0A1F44]/60">
                              <Loader2 className="h-4 w-4 animate-spin text-white" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-extrabold text-[#0A1F44]">
                            {uploadingPhoto ? 'Uploading photo…' : 'Photo ready to send'}
                          </p>
                          <p className="text-[11px] font-medium text-[#546E94]">
                            Add a caption or tap Send
                          </p>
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

                <form
                  onSubmit={(e) => void handleSendReply(e)}
                  className="flex items-center gap-2 p-3"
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
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#0B409C]/15 bg-[#F2F7FF] text-[#0B409C] transition hover:bg-[#E4EEFF] disabled:opacity-50"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="h-4.5 w-4.5 animate-spin" />
                    ) : (
                      <ImagePlus className="h-5 w-5" />
                    )}
                  </motion.button>

                  <input
                    type="text"
                    value={replyText}
                    maxLength={1500}
                    onChange={(e) => {
                      setReplyText(e.target.value);
                      sendTyping(Boolean(e.target.value.trim()), selectedUser.id);
                    }}
                    placeholder={`Reply to ${selectedUser.full_name}…`}
                    className="hoor-input h-11 flex-1 rounded-xl px-3.5 text-sm font-medium"
                  />
                  <motion.button
                    type="submit"
                    data-no-morph="true"
                    whileTap={{ scale: 0.93 }}
                    disabled={!canSendReply}
                    className="hoor-btn-emerald inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold disabled:opacity-50"
                  >
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    <span>Send</span>
                  </motion.button>
                </form>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
