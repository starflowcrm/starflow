"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/states";
import { savedRepliesApi, errorMessage, type SavedReply } from "@/lib/api";

/** The agency's shared library of saved replies. */
export function SavedRepliesDialog({
  open,
  onOpenChange,
  replies,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  replies: SavedReply[];
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState<SavedReply | null>(null);
  const [shortcut, setShortcut] = useState("");
  const [folder, setFolder] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const reset = () => { setEditing(null); setShortcut(""); setFolder(""); setText(""); };

  const edit = (reply: SavedReply) => {
    setEditing(reply); setShortcut(reply.shortcut); setFolder(reply.folder); setText(reply.text); setError("");
  };

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    setBusy(true);
    setError("");
    try {
      await action();
      reset();
      onChanged();
    } catch (err) {
      setError(errorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const data = { shortcut: shortcut.trim().replace(/^\//, ""), folder: folder.trim(), text: text.trim() };
    return run(() => (editing ? savedRepliesApi.update(editing.id, data) : savedRepliesApi.create(data)), "Could not save the reply");
  };

  const folders = Array.from(new Set(replies.map((r) => r.folder).filter(Boolean)));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Saved replies</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Everyone on your team can use these by typing / in a chat. Write {"{name}"} where the fan&apos;s first name should go.
          </p>
          {error && <Notice>{error}</Notice>}
          <div className="space-y-3 rounded-lg border bg-card p-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sr-shortcut">Shortcut</Label>
                <Input id="sr-shortcut" value={shortcut} onChange={(e) => setShortcut(e.target.value)} placeholder="hello" maxLength={40} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sr-folder">Folder (optional)</Label>
                <Input id="sr-folder" list="sr-folders" value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="Greetings" maxLength={60} />
                <datalist id="sr-folders">{folders.map((f) => <option key={f} value={f} />)}</datalist>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sr-text">Reply</Label>
              <Textarea id="sr-text" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Hey {name}, thanks for the message!" />
            </div>
            <div className="flex gap-2">
              <Button onClick={save} disabled={busy || !shortcut.trim() || !text.trim()}>{editing ? "Save changes" : "Add reply"}</Button>
              {editing && <Button variant="ghost" onClick={reset} disabled={busy}>Cancel</Button>}
            </div>
          </div>
          {replies.length > 0 && (
            <ul className="divide-y rounded-lg border">
              {replies.map((reply) => (
                <li key={reply.id} className="flex items-center gap-2 py-1.5 pl-3 pr-1">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">
                      <span className="font-mono text-xs text-brand">/{reply.shortcut}</span>
                      {reply.folder && <span className="ml-2 text-xs text-info">{reply.folder}</span>}
                    </span>
                    <span className="block truncate text-sm text-muted-foreground">{reply.text}</span>
                  </span>
                  <Button variant="ghost" size="icon" aria-label={`Edit /${reply.shortcut}`} onClick={() => edit(reply)} disabled={busy}><Pencil /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Delete /${reply.shortcut}`} onClick={() => run(() => savedRepliesApi.delete(reply.id), "Could not delete the reply")} disabled={busy}><Trash2 /></Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
