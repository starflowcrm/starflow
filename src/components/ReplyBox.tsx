"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { Eye, HandCoins, Loader2, Lock, Paperclip, Plus, SendHorizontal, Smile, X, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/states";
import type { SavedReply } from "@/lib/api";
import { cn } from "@/lib/utils";

const EMOJI = "😀 😁 😂 🤣 😊 😍 😘 😉 😎 🥰 😇 🙃 😋 😜 🤗 🤔 😏 😴 😢 😭 😡 🥺 😳 🤤 😈 💋 ❤️ 🧡 💛 💚 💙 💜 🖤 💔 💕 💖 🔥 ✨ ⭐ 🎉 🎁 💎 👀 👍 👎 👏 🙏 💪 🤝 👋 🙈 💦 🍑 🍒 🌹 🌸 ☀️ 🌙 ☕ 🍷 📸 🎬 💌 ✅ ❌ ❓ ❗".split(" ");

const MAX_FILE_MB = 50;

/** Fill in {name} and {first_name} with the fan's name. */
export function fillVariables(text: string, fanName: string): string {
  const name = (fanName || "").trim();
  const first = name.split(/\s+/)[0] || "";
  return text
    .replace(/\{\s*first_?name\s*\}/gi, first || "there")
    .replace(/\{\s*name\s*\}/gi, first || "there")
    .replace(/\{\s*full_?name\s*\}/gi, name || "there");
}

export function ReplyBox({
  onSend,
  onSendMedia,
  onSendLocked,
  onRequestTip,
  disabled,
  fanName = "",
  savedReplies = [],
  onManageReplies,
  onPickReply,
  inject,
  onEmptied,
  draftRef,
  initialText = "",
  onDraft,
  onPreviewReply,
  replyingTo,
  onCancelReply,
  onTyping,
}: {
  /** What was half typed in this chat before the person looked at another one. */
  initialText?: string;
  /** The words in the box changed, so the page can keep them for this chat. Empty when sent or cleared. */
  onDraft?: (text: string) => void;
  /** Called while the person types, so teammates in the same chat can be warned. Never reaches the fan. */
  onTyping?: () => void;
  onSend: (text: string) => Promise<void>;
  onSendMedia?: (file: File, caption: string) => Promise<void>;
  onSendLocked: () => void;
  onRequestTip?: () => void;
  disabled?: boolean;
  fanName?: string;
  savedReplies?: SavedReply[];
  onManageReplies?: () => void;
  /** A script was picked. The page fills it in for this fan and hands the words back through inject. */
  onPickReply?: (reply: SavedReply) => void;
  /** Words to put in the message box, for the person to change and send. */
  inject?: { text: string; n: number } | null;
  /** The chatter wiped the box by hand, so whatever comes next is their own words. */
  onEmptied?: () => void;
  /** Kept in step with the words in the box, for the page to read at the moment of a tap. */
  draftRef?: { current: string };
  /** Show a script with this fan's details filled in, before anything goes in the box. */
  onPreviewReply?: (reply: SavedReply) => void;
  replyingTo?: string | null;
  onCancelReply?: () => void;
}) {
  const [text, setText] = useState(initialText);
  const onDraftRef = useRef(onDraft);
  onDraftRef.current = onDraft;
  useEffect(() => { if (draftRef) draftRef.current = text; onDraftRef.current?.(text); }, [draftRef, text]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [repliesOpen, setRepliesOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // On touch screens this would open the keyboard over the chat
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (replyingTo && window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
  }, [replyingTo]);

  // Grow with the text, up to about six lines
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 144)}px`;
  }, [text]);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Typing "/" first opens the scripts, filtered by what follows
  const slash = text.startsWith("/") && !text.includes("\n") ? text.slice(1).toLowerCase() : null;
  const matches = useMemo(() => {
    if (slash === null && !repliesOpen) return [];
    const q = slash ?? "";
    return savedReplies.filter((r) => !q || r.shortcut.includes(q) || r.text.toLowerCase().includes(q) || r.folder.toLowerCase().includes(q)).slice(0, 30);
  }, [slash, repliesOpen, savedReplies]);
  const showReplies = (slash !== null || repliesOpen) && (savedReplies.length > 0 || repliesOpen);

  useEffect(() => { setHighlight(0); }, [slash]);

  // Words handed over while this box is open. What was handed to an earlier chat's
  // box is not for this one, so it must not replace this chat's own draft.
  const seenInject = useRef(inject);
  useEffect(() => {
    if (!inject || inject === seenInject.current) return;
    seenInject.current = inject;
    setText(inject.text);
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [inject]);

  const insertReply = (reply: SavedReply) => {
    setText(onPickReply ? "" : fillVariables(reply.text, fanName));
    onPickReply?.(reply);
    setRepliesOpen(false);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const pickFile = (picked: File | undefined) => {
    if (!picked) return;
    if (picked.size > MAX_FILE_MB * 1024 * 1024) {
      setError(`That file is too large. The limit is ${MAX_FILE_MB} MB.`);
      return;
    }
    setError(null);
    setFile(picked);
  };

  const send = async () => {
    const msg = text.trim();
    if ((!msg && !file) || sending) return;

    setSending(true);
    setError(null);
    try {
      if (file && onSendMedia) await onSendMedia(file, msg);
      else await onSend(msg);
      setText("");
      setFile(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send message");
    } finally {
      setSending(false);
      if (window.matchMedia("(pointer: fine)").matches) setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (showReplies && matches.length > 0) {
      if (e.key === "ArrowDown") { e.preventDefault(); setHighlight((h) => (h + 1) % matches.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setHighlight((h) => (h - 1 + matches.length) % matches.length); return; }
      if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") { e.preventDefault(); insertReply(matches[highlight]); return; }
    }
    if (e.key === "Escape" && (showReplies || emojiOpen || quickOpen)) { e.stopPropagation(); setRepliesOpen(false); setEmojiOpen(false); setQuickOpen(false); if (slash !== null) setText(""); return; }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const addEmoji = (emoji: string) => {
    const el = inputRef.current;
    const at = el?.selectionStart ?? text.length;
    setText(text.slice(0, at) + emoji + text.slice(el?.selectionEnd ?? at));
  };

  let lastFolder: string | null = null;

  return (
    <div className="relative shrink-0 border-t bg-sidebar px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] group-data-[keyboard]/shell:pb-2 md:px-4 md:pb-3 md:pt-3">
      <div className="mx-auto max-w-3xl">
        {showReplies && (
          <div className="absolute inset-x-0 bottom-full z-20 mx-auto max-h-[50dvh] max-w-3xl overflow-y-auto overscroll-contain rounded-t-xl border bg-popover p-2 text-popover-foreground shadow-float md:inset-x-4 md:mb-2 md:rounded-xl" role="listbox" aria-label="Scripts">
            <div className="flex items-center justify-between px-2 pb-1">
              <span className="text-xs font-medium text-muted-foreground">Scripts</span>
              <span className="flex items-center gap-1">
                {onManageReplies && <Button variant="ghost" size="sm" onClick={() => { setRepliesOpen(false); onManageReplies(); }}>Manage</Button>}
                <Button variant="ghost" size="icon" aria-label="Close scripts" onClick={() => { setRepliesOpen(false); if (slash !== null) setText(""); }}><X /></Button>
              </span>
            </div>
            {matches.length === 0 ? (
              <div className="px-2 py-4 text-center text-sm text-muted-foreground">
                {savedReplies.length === 0 ? "No scripts yet." : "Nothing matches."}
              </div>
            ) : matches.map((reply, i) => {
              const header = reply.folder !== lastFolder ? reply.folder : null;
              lastFolder = reply.folder;
              return (
                <div key={reply.id}>
                  {header !== null && header !== "" && <div className="px-2 pb-0.5 pt-2 text-xs font-semibold text-info">{header}</div>}
                  <div className="flex items-center gap-1">
                  <button
                    type="button"
                    role="option"
                    aria-selected={i === highlight}
                    onClick={() => insertReply(reply)}
                    className={cn("flex min-h-11 w-full items-baseline gap-2 rounded-lg px-2 py-2 text-left", "min-w-0 flex-1", i === highlight ? "bg-accent text-accent-foreground" : "hover:bg-accent/60")}
                  >
                    {reply.shortcut && <span className="shrink-0 font-mono text-xs text-brand">/{reply.shortcut}</span>}
                    <span className="line-clamp-2 text-sm">{reply.text}</span>
                  </button>
                  {onPreviewReply && (
                    <Button type="button" variant="ghost" size="icon" aria-label={`Preview ${reply.shortcut ? `/${reply.shortcut}` : "this script"} for this fan`} title="Preview for this fan"
                      onClick={() => onPreviewReply(reply)}><Eye /></Button>
                  )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {quickOpen && (
          <div className="absolute inset-x-0 bottom-full z-20 mx-auto max-w-3xl rounded-t-xl border bg-popover p-2 text-popover-foreground shadow-float md:hidden" role="menu" aria-label="Quick actions">
            {([
              [Lock, "Locked media", "Pick from the vault and set a price in Stars", onSendLocked],
              onRequestTip && [HandCoins, "Tip request", "Ask for a tip, with the look you choose", onRequestTip],
              [Zap, "Scripts", "Messages, sequences and FAQ answers. Typing / opens them too.", () => setRepliesOpen(true)],
              onSendMedia && [Paperclip, "Photo, video or file", "Sent as a normal free message", () => fileRef.current?.click()],
            ].filter(Boolean) as [typeof Lock, string, string, () => void][]).map(([Icon, label, hint, action]) => (
              <button key={label} type="button" role="menuitem" onClick={() => { setQuickOpen(false); action(); }} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-accent/60">
                <Icon className="h-5 w-5 shrink-0 text-brand" />
                <span className="min-w-0">
                  <span className="block font-medium">{label}</span>
                  <span className="block text-xs text-muted-foreground">{hint}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        {emojiOpen && (
          <div className="absolute inset-x-0 bottom-full z-20 mx-auto max-w-3xl rounded-t-xl border bg-popover p-2 shadow-float md:inset-x-4 md:mb-2 md:max-w-sm md:rounded-xl" aria-label="Emoji">
            <div className="grid max-h-48 grid-cols-8 gap-0.5 overflow-y-auto overscroll-contain md:grid-cols-10">
              {EMOJI.map((emoji) => (
                <button key={emoji} type="button" onClick={() => addEmoji(emoji)} className="flex h-10 items-center justify-center rounded-lg text-xl hover:bg-accent" aria-label={`Add ${emoji}`}>
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        )}
        {error && <Notice onRetry={send} className="mb-2">Not sent: {error}</Notice>}
        {replyingTo && (
          <div className="mb-2 flex items-center gap-2 rounded-lg border-l-2 border-info bg-muted/60 py-1 pl-3 pr-1 text-sm">
            <span className="min-w-0 flex-1 truncate"><span className="text-info">Replying to: </span>{replyingTo}</span>
            <Button variant="ghost" size="icon" onClick={onCancelReply} aria-label="Cancel reply"><X /></Button>
          </div>
        )}
        {file && (
          <div className="mb-2 flex items-center gap-3 rounded-lg border bg-card p-2">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="" className="h-12 w-12 rounded-lg object-cover" />
            ) : (
              <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-muted text-muted-foreground"><Paperclip className="h-5 w-5" /></span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{file.name}</span>
              <span className="block text-xs text-muted-foreground">
                {sending ? "Sending..." : `${(file.size / 1024 / 1024).toFixed(1)} MB. Sent as a normal (free) message.`}
              </span>
            </span>
            <Button variant="ghost" size="icon" onClick={() => setFile(null)} disabled={sending} aria-label="Remove attachment"><X /></Button>
          </div>
        )}
        <div className="flex items-end gap-0.5 md:gap-1.5">
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            accept="image/*,video/*,audio/*,application/pdf,.zip,.txt,.doc,.docx"
            onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }}
          />
          <Button variant="ghost" size="icon" className="h-11 w-10 shrink-0 text-brand md:hidden" onClick={() => { setQuickOpen((o) => !o); setEmojiOpen(false); setRepliesOpen(false); }} aria-label="Quick actions: locked media, tip request, scripts, files" aria-expanded={quickOpen}>
            <Plus className={cn("transition-transform", quickOpen && "rotate-45")} />
          </Button>
          <Button variant="ghost" className="h-11 min-w-10 shrink-0 px-2 text-brand max-md:hidden md:px-3" onClick={onSendLocked} aria-label="Send locked media">
            <Lock />
            <span className="max-lg:hidden">Send locked</span>
          </Button>
          {onRequestTip && (
            <Button variant="ghost" className="h-11 min-w-10 shrink-0 px-2 text-brand max-md:hidden md:px-3" onClick={onRequestTip} aria-label="Request a tip" title="Request a tip">
              <HandCoins />
              <span className="max-xl:hidden">Request tip</span>
            </Button>
          )}
          {onSendMedia && (
            <Button variant="ghost" size="icon" className="h-11 w-10 shrink-0 max-md:hidden" onClick={() => fileRef.current?.click()} aria-label="Attach a photo, video or file" title="Attach a photo, video or file">
              <Paperclip />
            </Button>
          )}
          <Button variant="ghost" size="icon" className="h-11 w-10 shrink-0 max-md:hidden" onClick={() => { setRepliesOpen((o) => !o); setEmojiOpen(false); }} aria-label="Scripts" title="Saved replies (type /)" aria-expanded={showReplies}>
            <Zap />
          </Button>
          <Textarea
            ref={inputRef}
            rows={1}
            aria-label="Message"
            value={text}
            onChange={(e) => { setText(e.target.value); if (e.target.value.trim()) onTyping?.(); else if (text.trim()) onEmptied?.(); }}
            onFocus={() => setQuickOpen(false)}
            onKeyDown={handleKeyDown}
            onPaste={(e) => { const pasted = e.clipboardData.files?.[0]; if (pasted && onSendMedia) { e.preventDefault(); pickFile(pasted); } }}
            placeholder={file ? "Add a caption..." : "Type a message, or / for scripts"}
            enterKeyHint="send"
            disabled={disabled || sending}
            className="min-h-11 flex-1 resize-none sm:placeholder:overflow-hidden sm:placeholder:text-ellipsis sm:placeholder:whitespace-nowrap"
          />
          <Button variant="ghost" size="icon" className="h-11 w-10 shrink-0" onClick={() => { setEmojiOpen((o) => !o); setRepliesOpen(false); setQuickOpen(false); }} aria-label="Emoji" aria-expanded={emojiOpen}>
            <Smile />
          </Button>
          <Button onClick={send} disabled={(!text.trim() && !file) || sending || disabled} aria-label={sending ? "Sending" : "Send"} className="h-11 max-lg:w-11 max-lg:px-0">
            {sending ? <Loader2 className="animate-spin" /> : <SendHorizontal />}
            <span className="max-lg:hidden">Send</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
