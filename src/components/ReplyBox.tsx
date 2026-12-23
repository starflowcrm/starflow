"use client";

import { useState, useRef, useEffect } from "react";
import { Loader2, Lock, SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/states";

export function ReplyBox({
  onSend,
  onSendLocked,
  disabled,
}: {
  onSend: (text: string) => Promise<void>;
  onSendLocked: () => void;
  disabled?: boolean;
}) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // On touch screens this would open the keyboard over the chat
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
  }, []);

  // Grow with the text, up to about six lines
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 144)}px`;
  }, [text]);

  const send = async () => {
    const msg = text.trim();
    if (!msg || sending) return;

    setSending(true);
    setError(null);
    try {
      await onSend(msg);
      setText("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send message");
    } finally {
      setSending(false);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="shrink-0 border-t bg-sidebar px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] group-data-[keyboard]/shell:pb-2 md:px-4 md:pb-3 md:pt-3">
      <div className="mx-auto max-w-3xl">
        {error && <Notice onRetry={send} className="mb-2">Not sent: {error}</Notice>}
        <div className="flex items-end gap-1.5">
          <Button variant="ghost" className="h-11 px-3 text-brand" onClick={onSendLocked} aria-label="Send locked media">
            <Lock />
            <span className="max-md:hidden">Send locked</span>
          </Button>
          <Textarea
            ref={inputRef}
            rows={1}
            aria-label="Message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            enterKeyHint="send"
            disabled={disabled || sending}
            className="min-h-11 flex-1 resize-none"
          />
          <Button onClick={send} disabled={!text.trim() || sending || disabled} aria-label={sending ? "Sending" : "Send"} className="h-11 max-md:w-11 max-md:px-0">
            {sending ? <Loader2 className="animate-spin" /> : <SendHorizontal />}
            <span className="max-md:hidden">Send</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
