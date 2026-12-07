"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo, memo } from 'react';
import { createPortal } from 'react-dom';
import {
  X, ArrowUp, Loader2, History, Plus, Trash2,
  MessageSquare, Copy, Check, ArrowUpRight, Sparkles
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getSavedAiConversations,
  saveAiConversation,
  syncAiConversationsFromFirestore,
  deleteAiConversation,
} from '../utils/aiConversations';

const FAB_POS_KEY = 'watchanime_ask_ai_fab_pos';

function createConvId() {
  return `ai_conv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function formatRelativeTime(iso) {
  if (!iso) return '';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (isNaN(diffMs) || diffMs < 0) return '';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function formatInline(line) {
  const parts = String(line).split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={idx} className="px-1.5 py-0.5 rounded bg-white/[0.08] text-zinc-100 text-[12px] font-mono">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedMessageBody({ text }) {
  const lines = useMemo(() => String(text || '').split('\n'), [text]);

  return (
    <div className="space-y-2 text-[13.5px] leading-[1.62] text-zinc-200 break-words">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;

        if (/^###\s+/.test(trimmed)) {
          return (
            <h4 key={i} className="text-[13px] font-semibold text-white pt-1">
              {formatInline(trimmed.replace(/^###\s+/, ''))}
            </h4>
          );
        }

        if (/^[-*•]\s+/.test(trimmed)) {
          return (
            <div key={i} className="flex items-start gap-2.5 pl-0.5">
              <span className="w-1 h-1 rounded-full bg-zinc-400 mt-[9px] shrink-0" />
              <span className="flex-1">{formatInline(trimmed.replace(/^[-*•]\s+/, ''))}</span>
            </div>
          );
        }

        if (/^\d+\.\s+/.test(trimmed)) {
          const match = trimmed.match(/^(\d+\.)\s+(.*)$/);
          return (
            <div key={i} className="flex items-start gap-2 pl-0.5">
              <span className="text-zinc-400 font-semibold text-xs mt-0.5 shrink-0 tabular-nums">
                {match?.[1]}
              </span>
              <span className="flex-1">{formatInline(match?.[2] || trimmed)}</span>
            </div>
          );
        }

        return <p key={i}>{formatInline(trimmed)}</p>;
      })}
    </div>
  );
}

const ChatMessageItem = memo(function ChatMessageItem({ msg }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!msg?.content || typeof navigator === 'undefined') return;
    navigator.clipboard?.writeText(msg.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }).catch(() => {});
  };

  if (msg.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] sm:max-w-[78%] rounded-2xl rounded-br-md bg-white/[0.11] border border-white/[0.08] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white break-words">
          {msg.content}
        </div>
      </div>
    );
  }

  return (
    <div className="group flex flex-col gap-1.5 pr-1 sm:pr-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-white text-black text-[10px] font-black flex items-center justify-center tracking-tight shrink-0">
            G
          </span>
          <span className="text-[11px] font-semibold tracking-wide text-zinc-400">
            Ganesh
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.06] transition cursor-pointer"
          title="Copy reply"
          aria-label="Copy reply"
        >
          {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
        </button>
      </div>

      <div className="pl-7">
        <FormattedMessageBody text={msg.content} />
      </div>
    </div>
  );
});

const ConversationRow = memo(function ConversationRow({ conv, isActive, onLoad, onDelete }) {
  return (
    <div
      onClick={() => onLoad(conv)}
      className={`group p-3 rounded-xl border transition cursor-pointer flex items-center justify-between gap-3 ${
        isActive
          ? 'bg-white/[0.08] border-white/25'
          : 'bg-white/[0.025] hover:bg-white/[0.055] border-white/[0.07]'
      }`}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-2 text-[11px]">
          <span className="font-semibold text-zinc-200 truncate max-w-[160px] sm:max-w-[220px]">
            {conv.mediaTitle}
          </span>
          <span className="text-zinc-500">·</span>
          <span className="text-zinc-400 shrink-0">
            {conv.mediaType}
            {conv.releaseYear ? ` (${conv.releaseYear})` : ''}
          </span>
        </div>

        <p className="text-xs font-medium text-white truncate">
          {conv.title}
        </p>

        <div className="flex items-center gap-2 text-[10px] text-zinc-500">
          <span>{conv.messages?.length || 0} messages</span>
          <span>·</span>
          <span>{formatRelativeTime(conv.updatedAt || conv.createdAt)}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => onDelete(e, conv.id)}
        className="p-2 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer shrink-0"
        title="Delete conversation"
        aria-label="Delete conversation"
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
});

export default function AskAiWidget({
  mediaId = '',
  title = '',
  type = 'Media',
  releaseYear = '',
  genres = [],
  rating = '',
  overview = '',
  extra = '',
  watchProgress = null,
}) {
  const { currentUser } = useAuth();
  const cleanTitle = (title || 'this title').trim();
  const cleanYear = releaseYear ? String(releaseYear).trim() : '';
  const cleanType = type || 'Media';

  const [isOpen, setIsOpen] = useState(false);
  const [showConversations, setShowConversations] = useState(false);
  const [convFilter, setConvFilter] = useState('current');

  // Active conversation state
  const [convId, setConvId] = useState(() => createConvId());
  const [convCreatedAt, setConvCreatedAt] = useState(() => new Date().toISOString());
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedConversations, setSavedConversations] = useState([]);

  // Fresh refs for popstate / close / unmount persistence
  const isOpenRef = useRef(isOpen);
  const convIdRef = useRef(convId);
  const convCreatedAtRef = useRef(convCreatedAt);
  const messagesRef = useRef(messages);
  const metaRef = useRef({ mediaId, cleanTitle, cleanType, cleanYear, uid: currentUser?.uid });

  isOpenRef.current = isOpen;
  convIdRef.current = convId;
  convCreatedAtRef.current = convCreatedAt;
  messagesRef.current = messages;
  metaRef.current = { mediaId, cleanTitle, cleanType, cleanYear, uid: currentUser?.uid };

  // Draggable FAB coordinates
  const [fabPos, setFabPos] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: false });
  const fabRef = useRef(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const clampPos = useCallback((x, y) => {
    if (typeof window === 'undefined') return { x: 16, y: 16 };
    const elWidth = fabRef.current?.offsetWidth || 104;
    const elHeight = fabRef.current?.offsetHeight || 40;
    const pad = 12;
    const maxX = Math.max(pad, window.innerWidth - elWidth - pad);
    const maxY = Math.max(pad, window.innerHeight - elHeight - pad);
    return {
      x: Math.min(Math.max(pad, x), maxX),
      y: Math.min(Math.max(pad, y), maxY),
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let initial = null;
    try {
      const saved = localStorage.getItem(FAB_POS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          initial = clampPos(parsed.x, parsed.y);
        }
      }
    } catch (_) {}

    const defaultBottomOffset = window.innerWidth < 768 ? 118 : 76;
    if (!initial) {
      initial = clampPos(window.innerWidth - 118, window.innerHeight - defaultBottomOffset);
    }
    setFabPos(initial);

    const onResize = () => {
      const resizeBottomOffset = window.innerWidth < 768 ? 118 : 76;
      setFabPos((prev) =>
        prev ? clampPos(prev.x, prev.y) : clampPos(window.innerWidth - 118, window.innerHeight - resizeBottomOffset)
      );
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [clampPos]);

  const refreshConversations = useCallback(() => {
    setSavedConversations(getSavedAiConversations());
  }, []);

  useEffect(() => {
    refreshConversations();
    if (currentUser?.uid) {
      syncAiConversationsFromFirestore(currentUser.uid).then(setSavedConversations);
    }
    const onUpdated = () => refreshConversations();
    window.addEventListener('watchanime_ai_conversations_updated', onUpdated);
    return () => window.removeEventListener('watchanime_ai_conversations_updated', onUpdated);
  }, [currentUser?.uid, refreshConversations]);

  const persistCurrentConversation = useCallback(() => {
    const msgs = messagesRef.current;
    if (!Array.isArray(msgs) || msgs.length === 0) return;
    const m = metaRef.current;
    void saveAiConversation(
      {
        id: convIdRef.current,
        mediaId: m.mediaId,
        mediaType: m.cleanType,
        mediaTitle: m.cleanTitle,
        releaseYear: m.cleanYear,
        messages: msgs,
        createdAt: convCreatedAtRef.current,
        updatedAt: new Date().toISOString(),
      },
      m.uid
    );
  }, []);

  useEffect(() => {
    return () => {
      persistCurrentConversation();
    };
  }, [persistCurrentConversation]);

  // Auto-resize textarea cleanly without forced layout loops
  const adjustTextareaHeight = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, []);

  useEffect(() => {
    adjustTextareaHeight();
  }, [inputText, adjustTextareaHeight]);

  const setUrlAiOpen = useCallback((open) => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (open) {
        if (url.searchParams.get('ai_open') === 'true') return;
        url.searchParams.set('ai_open', 'true');
        window.history.pushState({ ...(window.history.state || {}), ai_open: true }, '', url.toString());
      } else if (url.searchParams.has('ai_open')) {
        url.searchParams.delete('ai_open');
        window.history.replaceState({ ...(window.history.state || {}), ai_open: false }, '', url.toString());
      }
    } catch (_) {}
  }, []);

  const handleOpenModal = useCallback(() => {
    setIsOpen(true);
    setUrlAiOpen(true);
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [setUrlAiOpen]);

  const handleCloseModal = useCallback(() => {
    persistCurrentConversation();
    setIsOpen(false);
    setShowConversations(false);
    setUrlAiOpen(false);
  }, [persistCurrentConversation, setUrlAiOpen]);

  // Lock body scroll & notify MobileBottomNav when modal opens/closes
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    if (isOpen) {
      document.documentElement.setAttribute('data-ai-open', 'true');
    } else {
      document.documentElement.removeAttribute('data-ai-open');
    }
    window.dispatchEvent(new CustomEvent('watchanime_ai_modal_change', { detail: { open: isOpen } }));

    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      document.documentElement.removeAttribute('data-ai-open');
      window.dispatchEvent(new CustomEvent('watchanime_ai_modal_change', { detail: { open: false } }));
    };
  }, [isOpen]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('ai_open') === 'true') {
      setIsOpen(true);
    }

    const handlePopState = () => {
      const p = new URLSearchParams(window.location.search);
      const shouldBeOpen = p.get('ai_open') === 'true';
      if (!shouldBeOpen && isOpenRef.current) {
        persistCurrentConversation();
        setShowConversations(false);
      }
      setIsOpen(shouldBeOpen);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [persistCurrentConversation]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleCloseModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleCloseModal]);

  useEffect(() => {
    if (isOpen && !showConversations) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, isSending, isOpen, showConversations]);

  // Pointer drag handlers for movable floating icon
  const handleFabPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    const current = fabPos || clampPos(window.innerWidth - 118, window.innerHeight - 76);
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: current.x,
      origY: current.y,
      moved: false,
    };
    setIsDragging(true);
  };

  useEffect(() => {
    if (!isDragging) return;

    const handleMove = (e) => {
      if (!dragStateRef.current.active) return;
      const dx = e.clientX - dragStateRef.current.startX;
      const dy = e.clientY - dragStateRef.current.startY;
      if (Math.hypot(dx, dy) > 6) {
        dragStateRef.current.moved = true;
      }
      setFabPos(clampPos(dragStateRef.current.origX + dx, dragStateRef.current.origY + dy));
    };

    const handleUp = () => {
      if (!dragStateRef.current.active) return;
      dragStateRef.current.active = false;
      setIsDragging(false);

      if (dragStateRef.current.moved) {
        setFabPos((latest) => {
          if (latest) {
            try {
              localStorage.setItem(FAB_POS_KEY, JSON.stringify(latest));
            } catch (_) {}
          }
          return latest;
        });
      } else {
        handleOpenModal();
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [isDragging, clampPos, handleOpenModal]);

  const suggestedQuestions = useMemo(() => {
    const tLower = cleanType.toLowerCase();
    const watchVerb = tLower.includes('manga') ? 'reading' : tLower.includes('audio') ? 'listening to' : 'watching';
    const creatorQ = tLower.includes('movie')
      ? `Main cast & director of ${cleanTitle}?`
      : tLower.includes('manga')
      ? `Author & what makes ${cleanTitle} stand out?`
      : `Main characters & why watch ${cleanTitle}?`;

    const hasProgress = Boolean(watchProgress && watchProgress.totalCount > 0 && watchProgress.watchedCount > 0);
    const hasNext = Boolean(watchProgress?.nextLabel && watchProgress.watchedCount < watchProgress.totalCount);

    if (hasProgress && hasNext) {
      return [
        `What's going to happen next in ${watchProgress.nextLabel}?`,
        `Give me the plot of ${watchProgress.nextLabel}`,
        `Recap up to ${watchProgress.lastWatchedLabel || 'where I stopped'} (no spoilers)`,
        creatorQ,
      ];
    }

    return [
      `What's the plot of ${cleanTitle}?`,
      `Is ${cleanTitle} worth ${watchVerb}? Spoiler-free verdict`,
      creatorQ,
      `Suggest similar titles to ${cleanTitle}`,
    ];
  }, [cleanTitle, cleanType, watchProgress]);

  const handleSendMessage = async (questionOverride = null) => {
    const text = (typeof questionOverride === 'string' ? questionOverride : inputText).trim();
    if (!text || isSending) return;

    setShowConversations(false);
    setErrorMsg('');

    const userMsg = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    const updatedHistory = [...messages, userMsg];
    setMessages(updatedHistory);
    if (typeof questionOverride !== 'string') {
      setInputText('');
    }
    setIsSending(true);

    try {
      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedHistory.map((m) => ({ role: m.role, content: m.content })),
          context: {
            id: mediaId,
            title: cleanTitle,
            type: cleanType,
            releaseYear: cleanYear,
            genres,
            rating,
            overview,
            extra,
            watchProgress,
          },
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.reply) {
        setErrorMsg(data?.error || 'Ganesh could not respond right now. Please try again.');
        return;
      }

      const aiMsg = {
        id: `msg_a_${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        createdAt: new Date().toISOString(),
      };

      const finalMsgs = [...updatedHistory, aiMsg];
      setMessages(finalMsgs);

      await saveAiConversation(
        {
          id: convId,
          mediaId,
          mediaType: cleanType,
          mediaTitle: cleanTitle,
          releaseYear: cleanYear,
          messages: finalMsgs,
          createdAt: convCreatedAt,
          updatedAt: new Date().toISOString(),
        },
        currentUser?.uid
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Network error while asking Ganesh.');
    } finally {
      setIsSending(false);
    }
  };

  const handleStartNewChat = () => {
    persistCurrentConversation();
    setConvId(createConvId());
    setConvCreatedAt(new Date().toISOString());
    setMessages([]);
    setErrorMsg('');
    setShowConversations(false);
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  };

  const handleLoadConversation = useCallback((conv) => {
    if (!conv) return;
    persistCurrentConversation();
    setConvId(conv.id);
    setConvCreatedAt(conv.createdAt || new Date().toISOString());
    setMessages(Array.isArray(conv.messages) ? conv.messages : []);
    setErrorMsg('');
    setShowConversations(false);
  }, [persistCurrentConversation]);

  const handleDeleteConversation = useCallback(async (e, targetId) => {
    e.stopPropagation();
    await deleteAiConversation(targetId, currentUser?.uid);
    if (targetId === convIdRef.current) {
      setConvId(createConvId());
      setConvCreatedAt(new Date().toISOString());
      setMessages([]);
    }
    refreshConversations();
  }, [currentUser?.uid, refreshConversations]);

  const currentMediaConversations = useMemo(() => {
    return savedConversations.filter(
      (c) =>
        (mediaId && c.mediaId === String(mediaId)) ||
        (cleanTitle && c.mediaTitle?.toLowerCase() === cleanTitle.toLowerCase())
    );
  }, [savedConversations, mediaId, cleanTitle]);

  const displayedConversations = convFilter === 'current' ? currentMediaConversations : savedConversations;

  return (
    <>
      {/* ── Sleek Movable Floating Trigger ──────────────────────────────────── */}
      {fabPos && !isOpen && (
        <button
          ref={fabRef}
          type="button"
          onPointerDown={handleFabPointerDown}
          style={{
            left: `${fabPos.x}px`,
            top: `${fabPos.y}px`,
            touchAction: 'none',
          }}
          className={`fixed z-40 h-10 px-3.5 rounded-full bg-[#0e121c]/90 md:backdrop-blur-xl border border-white/15 text-zinc-100 shadow-[0_10px_28px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.14)] flex items-center gap-2 select-none cursor-grab active:cursor-grabbing transition-[transform,border-color,background-color] duration-150 ${
            isDragging ? 'scale-105 border-white/35 bg-[#151b2b]' : 'hover:border-white/30 hover:bg-[#141927]'
          }`}
          title="Ask Ganesh AI (Drag to move)"
          aria-label="Ask Ganesh AI"
        >
          <span className="w-5 h-5 rounded-full bg-white text-black text-[10px] font-black flex items-center justify-center shrink-0">
            G
          </span>
          <span className="text-xs font-semibold tracking-tight whitespace-nowrap">Ask AI</span>
        </button>
      )}

      {/* ── Modern Responsive Ganesh AI Modal (Portal to document.body, Fullscreen mobile / Floating dialog PC) ── */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[999] flex items-end md:items-center justify-center md:p-5 bg-black/75 md:backdrop-blur-sm"
          onClick={handleCloseModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full h-[100dvh] md:h-[min(82vh,680px)] md:w-[520px] lg:w-[560px] md:max-w-[92vw] bg-[#090c14] md:bg-[#090c14]/95 md:backdrop-blur-2xl rounded-none md:rounded-2xl border-0 md:border md:border-white/[0.1] shadow-[0_24px_80px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden"
          >
            {/* Minimal Editorial Top Header */}
            <header className="px-4 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0 bg-[#0b0f19]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white text-black text-xs font-black flex items-center justify-center shrink-0 shadow-sm">
                  G
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-[13px] font-semibold text-white tracking-tight truncate">
                      Ganesh
                    </h3>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-400 font-medium">
                      AI
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 truncate">
                    {cleanTitle}
                    <span className="text-zinc-600"> · </span>
                    {cleanType}
                    {cleanYear ? ` (${cleanYear})` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowConversations((prev) => !prev)}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 border transition cursor-pointer ${
                    showConversations
                      ? 'bg-white text-black border-white'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-zinc-300 hover:text-white'
                  }`}
                  title="Saved Conversations"
                >
                  <History size={13} />
                  <span>Chats</span>
                  {savedConversations.length > 0 && (
                    <span
                      className={`text-[10px] font-mono ${
                        showConversations ? 'text-black/70' : 'text-zinc-400'
                      }`}
                    >
                      {savedConversations.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleStartNewChat}
                  className="h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300 hover:text-white text-[11px] font-medium flex items-center gap-1 transition cursor-pointer"
                  title="Start New Chat"
                >
                  <Plus size={13} />
                  <span className="hidden sm:inline">New</span>
                </button>

                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="w-8 h-8 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-400 hover:text-white flex items-center justify-center transition cursor-pointer"
                  aria-label="Close Ask AI"
                >
                  <X size={15} />
                </button>
              </div>
            </header>

            {/* Subtle Progress Strip when Episodic Watch Progress Exists */}
            {watchProgress && watchProgress.totalCount > 0 && (
              <div className="px-4 sm:px-5 py-1.5 bg-white/[0.02] border-b border-white/[0.05] flex items-center justify-between gap-2 text-[11px] text-zinc-400 shrink-0">
                <span className="truncate">
                  Progress:{' '}
                  <strong className="text-zinc-200 font-medium">
                    {watchProgress.watchedCount}/{watchProgress.totalCount}{' '}
                    {watchProgress.unitLabel?.toLowerCase() || 'ep'}s watched
                  </strong>
                </span>
                {watchProgress.nextLabel && watchProgress.watchedCount < watchProgress.totalCount && (
                  <span className="text-emerald-400/90 font-medium truncate max-w-[48%] shrink-0">
                    Next: {watchProgress.nextLabel.split(':')[0]}
                  </span>
                )}
              </div>
            )}

            {/* ── View Switcher: Saved Conversations OR Active Chat ── */}
            {showConversations ? (
              <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3 custom-scrollbar">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07]">
                    <button
                      type="button"
                      onClick={() => setConvFilter('current')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                        convFilter === 'current'
                          ? 'bg-white/[0.12] text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      This Title ({currentMediaConversations.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setConvFilter('all')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                        convFilter === 'all'
                          ? 'bg-white/[0.12] text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      All Saved ({savedConversations.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowConversations(false)}
                    className="text-xs text-zinc-300 hover:text-white font-medium cursor-pointer"
                  >
                    Back to chat
                  </button>
                </div>

                {displayedConversations.length === 0 ? (
                  <div className="py-16 text-center space-y-2.5">
                    <MessageSquare size={26} className="mx-auto text-zinc-600" />
                    <p className="text-xs text-zinc-400">
                      {convFilter === 'current'
                        ? `No saved chats for "${cleanTitle}" yet.`
                        : 'No saved conversations yet.'}
                    </p>
                    <button
                      type="button"
                      onClick={handleStartNewChat}
                      className="px-3.5 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold cursor-pointer transition"
                    >
                      Start a conversation
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {displayedConversations.map((conv) => (
                      <ConversationRow
                        key={conv.id}
                        conv={conv}
                        isActive={conv.id === convId}
                        onLoad={handleLoadConversation}
                        onDelete={handleDeleteConversation}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Scrollable Messages Area */}
                <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5 custom-scrollbar">
                  {messages.length === 0 ? (
                    <div className="h-full flex flex-col justify-between gap-6 py-2">
                      <div className="space-y-2.5 pt-2">
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
                          <Sparkles size={12} className="text-zinc-300" />
                          <span>Spoiler-aware assistant</span>
                        </div>
                        <h4 className="text-base sm:text-lg font-semibold text-white tracking-tight">
                          Ask Ganesh about {cleanTitle}
                        </h4>
                        <p className="text-xs sm:text-[13px] text-zinc-400 leading-relaxed max-w-md">
                          {watchProgress && watchProgress.watchedCount > 0
                            ? `Tracking your progress (${watchProgress.watchedCount}/${watchProgress.totalCount} completed). Ask what happens next, request a recap, or explore trivia.`
                            : `Get a spoiler-free breakdown, cast highlights, plot overview, watch tips, or tailored recommendations.`}
                        </p>

                        {currentMediaConversations.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setConvFilter('current');
                              setShowConversations(true);
                            }}
                            className="inline-flex items-center gap-1.5 pt-1 text-xs font-medium text-zinc-300 hover:text-white underline underline-offset-4 cursor-pointer"
                          >
                            <History size={12} />
                            <span>Resume previous chat ({currentMediaConversations.length})</span>
                          </button>
                        )}
                      </div>

                      {/* Clean Suggestion Rows */}
                      <div className="space-y-2">
                        <span className="text-[11px] font-medium text-zinc-500 block">
                          Suggested questions
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {suggestedQuestions.map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => handleSendMessage(q)}
                              className="group p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.075] border border-white/[0.08] hover:border-white/[0.16] text-left transition cursor-pointer flex items-center justify-between gap-2 active:scale-[0.99]"
                            >
                              <span className="text-xs text-zinc-300 group-hover:text-white leading-snug line-clamp-2">
                                {q}
                              </span>
                              <ArrowUpRight
                                size={13}
                                className="text-zinc-500 group-hover:text-zinc-200 shrink-0 transition"
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {messages.map((msg) => (
                        <ChatMessageItem key={msg.id} msg={msg} />
                      ))}

                      {isSending && (
                        <div className="flex items-center gap-2.5 pl-0.5 text-xs text-zinc-400">
                          <span className="w-5 h-5 rounded-md bg-white text-black text-[10px] font-black flex items-center justify-center shrink-0">
                            G
                          </span>
                          <Loader2 size={13} className="animate-spin text-zinc-400" />
                          <span>Ganesh is thinking...</span>
                        </div>
                      )}

                      {errorMsg && (
                        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs">
                          {errorMsg}
                        </div>
                      )}
                    </>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Compact Suggested Strip when conversation is already active */}
                {messages.length > 0 && (
                  <div className="px-4 sm:px-5 pt-2 pb-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-white/[0.06] shrink-0">
                    {suggestedQuestions.slice(0, 3).map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={isSending}
                        onClick={() => handleSendMessage(q)}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-[11px] text-zinc-300 hover:text-white whitespace-nowrap shrink-0 transition cursor-pointer disabled:opacity-40"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}

                {/* Modern Pill Input Bar */}
                <div className="p-3 sm:px-5 sm:py-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#090c14] border-t border-white/[0.07] shrink-0">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendMessage();
                    }}
                    className="flex items-end gap-2 rounded-2xl bg-white/[0.05] border border-white/[0.1] focus-within:border-white/25 px-3 py-1.5 transition"
                  >
                    <textarea
                      ref={inputRef}
                      rows={1}
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendMessage();
                        }
                      }}
                      placeholder={`Ask Ganesh anything about ${cleanTitle}...`}
                      className="flex-1 max-h-28 min-h-[36px] py-1.5 bg-transparent text-[13px] sm:text-sm text-white placeholder-zinc-500 focus:outline-none resize-none leading-snug"
                    />
                    <button
                      type="submit"
                      disabled={!inputText.trim() || isSending}
                      className="w-8 h-8 mb-0.5 rounded-xl bg-white text-black hover:bg-zinc-200 disabled:bg-white/[0.08] disabled:text-zinc-500 flex items-center justify-center transition cursor-pointer disabled:cursor-not-allowed shrink-0"
                      aria-label="Send message"
                    >
                      {isSending ? <Loader2 size={14} className="animate-spin" /> : <ArrowUp size={15} strokeWidth={2.5} />}
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
