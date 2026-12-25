"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loading, Notice } from "@/components/ui/states";
import { VaultThumb } from "@/components/VaultThumb";
import { cn, starsText } from "@/lib/utils";
import { messagesApi, vaultApi, getAuthData, errorMessage } from "@/lib/api";

interface VaultItem {
  id: number;
  name: string;
  media_type: "photo" | "video";
  file_id: string;
  default_star_price: number;
  folder_id?: number | null;
}

interface VaultFolder {
  id: number;
  name: string;
}

interface SendLockedModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversationId: number;
  conversationAccountId?: number;
  onSent: (message: {
    id: number;
    conversation_id: number;
    telegram_message_id: number | null;
    text: string;
    is_outgoing: boolean;
    sender_name: string;
    timestamp: string;
  }) => void;
  /** From a script: open on this vault item with the price and the words filled in. The chatter still checks and sends. */
  preset?: { vaultItemId?: number; stars?: number | null; caption?: string } | null;
}

export function SendLockedModal({ open, onOpenChange, conversationId, conversationAccountId, onSent, preset }: SendLockedModalProps) {
  // The preset is read once, when the window opens
  const [wantedItem] = useState(preset?.vaultItemId ?? null);
  const [wantedStars] = useState(preset?.stars ?? null);
  const [tab, setTab] = useState<"upload" | "vault">(preset?.vaultItemId ? "vault" : "upload");
  const [starCount, setStarCount] = useState(preset?.stars ? String(preset.stars) : "100");
  const [caption, setCaption] = useState(preset?.caption ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const [vaultItems, setVaultItems] = useState<VaultItem[]>([]);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [vaultLoaded, setVaultLoaded] = useState(false);
  const [vaultError, setVaultError] = useState("");
  const [selectedVaultItem, setSelectedVaultItem] = useState<VaultItem | null>(null);
  const [vaultFolders, setVaultFolders] = useState<VaultFolder[]>([]);
  const [vaultFolder, setVaultFolder] = useState<number | null>(null);
  const [vaultQuery, setVaultQuery] = useState("");
  const shownItems = vaultItems.filter((item) =>
    (vaultFolder === null || item.folder_id === vaultFolder) &&
    (!vaultQuery.trim() || item.name.toLowerCase().includes(vaultQuery.trim().toLowerCase()))
  );

  const mediaType: "photo" | "video" | null = file
    ? file.type.startsWith("video/") ? "video" : "photo"
    : null;

  const reset = () => {
    setStarCount("100"); setCaption(""); setFile(null); setError("");
    setSending(false); setSelectedVaultItem(null); setTab("upload");
    if (fileRef.current) fileRef.current.value = "";
  };

  const loadVault = useCallback(() => {
    setVaultLoading(true);
    setVaultError("");
    vaultApi.list(conversationAccountId)
      .then((data) => {
        setVaultItems(data.items ?? []);
        const wanted = wantedItem ? (data.items ?? []).find((item: VaultItem) => item.id === wantedItem) : null;
        if (wanted) { setSelectedVaultItem(wanted); if (!wantedStars) setStarCount(String(wanted.default_star_price)); }
        setVaultFolders(data.folders ?? []);
        setVaultLoaded(true);
      })
      .catch((err) => setVaultError(errorMessage(err, "Could not load the vault")))
      .finally(() => setVaultLoading(false));
  }, [conversationAccountId, wantedItem, wantedStars]);

  useEffect(() => {
    if (tab === "vault" && open && !vaultLoaded) loadVault();
  }, [tab, open, vaultLoaded, loadVault]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const stars = parseInt(starCount);
    if (isNaN(stars) || stars < 1 || stars > 10000) {
      setError("Star count must be between 1 and 10,000"); return;
    }

    if (tab === "upload" && !file) return;
    if (tab === "vault" && !selectedVaultItem) { setError("Select an item from the vault"); return; }

    setSending(true); setError("");

    try {
      const formData = new FormData();
      formData.append("conversation_id", String(conversationId));
      formData.append("star_count", String(stars));
      if (caption) formData.append("caption", caption);

      if (tab === "vault" && selectedVaultItem) {
        formData.append("vault_item_id", String(selectedVaultItem.id));
        formData.append("media_type", selectedVaultItem.media_type);
      } else if (file && mediaType) {
        formData.append("media_type", mediaType);
        formData.append("file", file);
      }

      const result = await messagesApi.sendPaidMediaForm(formData);
      onSent(result);
      reset();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send");
    } finally { setSending(false); }
  };

  return (
    <Dialog open={open} onOpenChange={v => { onOpenChange(v); reset(); }}>
      <DialogContent className="space-y-5 md:max-w-md">
        <DialogHeader>
          <DialogTitle>Send locked media</DialogTitle>
          <DialogDescription>The fan pays in Telegram Stars to unlock it.</DialogDescription>
        </DialogHeader>

        <div className="flex gap-1 rounded-lg bg-muted p-1">
          {(["upload", "vault"] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              aria-pressed={tab === key}
              className={cn(
                "min-h-10 flex-1 rounded-md font-medium transition-colors max-md:min-h-11",
                tab === key ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {key === "upload" ? "Upload new" : "From vault"}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <Notice>{error}</Notice>}

          {tab === "upload" ? (
            <div className="space-y-1.5">
              <Label htmlFor="locked-file">Photo or video</Label>
              <Input id="locked-file" ref={fileRef} type="file" accept="image/*,video/*"
                onChange={e => setFile(e.target.files?.[0] || null)} />
              {file && <p className="break-words text-xs text-muted-foreground">{file.name} ({mediaType}), {(file.size / 1024 / 1024).toFixed(1)} MB</p>}
            </div>
          ) : (
            <div className="space-y-1.5">
              <p className="font-medium">Pick from your vault</p>
              {vaultLoading ? (
                <Loading className="py-6">Loading vault...</Loading>
              ) : vaultError ? (
                <Notice onRetry={loadVault}>{vaultError}</Notice>
              ) : vaultItems.length === 0 ? (
                <p className="py-4 text-center text-muted-foreground">
                  The vault is empty. {getAuthData()?.role !== "agency" ? "Ask your agency to add items" : conversationAccountId ? <a href={`/accounts/${conversationAccountId}/vault`} className="font-medium text-brand underline underline-offset-2">Upload items</a> : "Upload items"}{getAuthData()?.role === "agency" && " first"}.
                </p>
              ) : (
                <>
                <Input type="search" aria-label="Search the vault" placeholder="Search by name" value={vaultQuery} onChange={e => setVaultQuery(e.target.value)} />
                {vaultFolders.length > 0 && (
                  <div className="flex gap-1.5 overflow-x-auto overscroll-x-contain py-1" role="group" aria-label="Folders">
                    {[{ id: null as number | null, name: "All" }, ...vaultFolders].map(folder => (
                      <button key={folder.id ?? "all"} type="button" aria-pressed={vaultFolder === folder.id} onClick={() => setVaultFolder(folder.id)}
                        className={cn("h-9 shrink-0 rounded-full border px-3 text-sm transition-colors", vaultFolder === folder.id ? "border-info bg-info/15 font-medium text-info" : "text-muted-foreground hover:bg-accent/60")}>
                        {folder.name}
                      </button>
                    ))}
                  </div>
                )}
                <div className="max-h-56 space-y-1 overflow-y-auto overscroll-contain rounded-lg border p-1">
                  {shownItems.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Nothing matches.</p>}
                  {shownItems.map(item => {
                    const selected = selectedVaultItem?.id === item.id;
                    return (
                      <button key={item.id} type="button" aria-pressed={selected}
                        onClick={() => { setSelectedVaultItem(item); setStarCount(String(item.default_star_price)); }}
                        className={cn("flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-1 text-left transition-colors", selected ? "bg-primary/15 ring-2 ring-inset ring-primary" : "hover:bg-accent")}>
                        <VaultThumb itemId={item.id} mediaType={item.media_type} />
                        <span className="min-w-0 flex-1 truncate">{item.name}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">{item.default_star_price} Stars</span>
                      </button>
                    );
                  })}
                </div>
                </>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="locked-price">Price in Stars</Label>
            <Input id="locked-price" type="number" inputMode="numeric" min={1} max={10000} value={starCount}
              onChange={e => setStarCount(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="locked-caption">Caption (optional)</Label>
            <Input id="locked-caption" value={caption} onChange={e => setCaption(e.target.value)}
              placeholder="Exclusive content..." />
          </div>

          <Button type="submit" size="lg" className="w-full"
            disabled={(tab === "upload" ? !file : !selectedVaultItem) || sending}>
            <Lock />
            {sending ? "Sending..." : `Send for ${starsText(starCount)}`}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
