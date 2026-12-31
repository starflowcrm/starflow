"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, Upload } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loading, Notice } from "@/components/ui/states";
import { VaultBrowser, VaultMarkLine, VaultPicture, type VaultMark } from "@/components/VaultBrowser";
import { cn, starsText } from "@/lib/utils";
import { folderLines, folderPathOf } from "@/lib/vaultBrowse";
import { messagesApi, vaultApi, getAuthData, errorMessage, type VaultChatFolder, type VaultChatItem } from "@/lib/api";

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

/** Step 1 is "browse" (pick from the vault). Step 2 is the price, the caption and Send, either
 *  for the picked vault item ("send") or for a file from this device ("upload"). */
type Step = "loading" | "browse" | "send" | "upload";

export function SendLockedModal({ open, onOpenChange, conversationId, conversationAccountId, onSent, preset }: SendLockedModalProps) {
  // The preset is read once, when the window opens
  const [wantedItem] = useState(preset?.vaultItemId ?? null);
  const [wantedStars] = useState(preset?.stars ?? null);
  const [step, setStep] = useState<Step>("loading");
  const [starCount, setStarCount] = useState(preset?.stars ? String(preset.stars) : "100");
  const [caption, setCaption] = useState(preset?.caption ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const layerRef = useRef<(() => boolean) | null>(null);

  const [vaultItems, setVaultItems] = useState<VaultChatItem[]>([]);
  const [vaultFolders, setVaultFolders] = useState<VaultChatFolder[]>([]);
  const [marks, setMarks] = useState<Record<string, VaultMark>>({});
  const [vaultLoaded, setVaultLoaded] = useState(false);
  const [vaultError, setVaultError] = useState("");
  const [selectedVaultItem, setSelectedVaultItem] = useState<VaultChatItem | null>(null);
  const lines = useMemo(() => folderLines(vaultFolders, vaultItems), [vaultFolders, vaultItems]);

  const mediaType: "photo" | "video" | null = file
    ? file.type.startsWith("video/") ? "video" : "photo"
    : null;

  const reset = () => {
    setStarCount("100"); setCaption(""); setFile(null); setError("");
    setSending(false); setSelectedVaultItem(null); setStep(vaultLoaded ? (vaultItems.length ? "browse" : "upload") : "loading");
    if (fileRef.current) fileRef.current.value = "";
  };

  // One request: what can be sent in this chat, and what this fan already got
  const loadVault = useCallback(() => {
    setVaultError("");
    setStep("loading");
    vaultApi.forChat(conversationId)
      .then((data) => {
        const items = data.items ?? [];
        setVaultItems(items);
        setVaultFolders(data.folders ?? []);
        setMarks(data.marks ?? {});
        setVaultLoaded(true);
        const wanted = wantedItem ? items.find((item) => item.id === wantedItem) : null;
        if (wanted) {
          // From a script: straight to step 2 with the item, the price and the words
          setSelectedVaultItem(wanted);
          if (!wantedStars) setStarCount(String(wanted.default_star_price));
          setStep("send");
        } else {
          setStep(items.length ? "browse" : "upload");
        }
      })
      .catch((err) => {
        // The vault could not be read: sending a new file still works
        setVaultError(errorMessage(err, "Could not load the vault"));
        setStep("upload");
      });
  }, [conversationId, wantedItem, wantedStars]);

  useEffect(() => {
    if (open && !vaultLoaded) loadVault();
    // Only when the window opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pick = (item: VaultChatItem) => {
    setSelectedVaultItem(item);
    setStarCount(String(item.default_star_price));
    setError("");
    setStep("send");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const stars = parseInt(starCount);
    if (isNaN(stars) || stars < 1 || stars > 10000) {
      setError("Star count must be between 1 and 10,000"); return;
    }

    if (step === "upload" && !file) return;
    if (step === "send" && !selectedVaultItem) { setError("Select an item from the vault"); return; }

    setSending(true); setError("");

    try {
      const formData = new FormData();
      formData.append("conversation_id", String(conversationId));
      formData.append("star_count", String(stars));
      if (caption) formData.append("caption", caption);

      if (step === "send" && selectedVaultItem) {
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

  const browsing = step === "browse";
  const isAgency = getAuthData()?.role === "agency";
  const chosenPath = selectedVaultItem ? folderPathOf(selectedVaultItem, lines) : "";

  return (
    <Dialog open={open} onOpenChange={v => {
      // Esc or a tap outside closes the bigger look or the folder list first
      if (!v && browsing && layerRef.current?.()) return;
      onOpenChange(v); reset();
    }}>
      <DialogContent className={cn(
        browsing
          ? "flex flex-col overflow-hidden p-0 pb-0 max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:rounded-none max-sm:border-0 sm:h-[88dvh] sm:max-w-[900px] sm:p-0"
          : "space-y-5 md:max-w-md"
      )}>
        {browsing ? (
          <>
            <div className="flex items-center gap-2 p-3 pb-0 pr-14 sm:p-4 sm:pb-0 sm:pr-14">
              <DialogHeader className="min-w-0 flex-1 pr-0">
                <DialogTitle>Send locked media</DialogTitle>
                <DialogDescription>Step 1 of 2: pick from the vault.</DialogDescription>
              </DialogHeader>
              <Button type="button" variant="outline" onClick={() => { setError(""); setStep("upload"); }}>
                <Upload />Upload new
              </Button>
            </div>
            <VaultBrowser items={vaultItems} folders={vaultFolders} marks={marks}
              selectedId={selectedVaultItem?.id ?? null} onPick={pick} layerRef={layerRef} />
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Send locked media</DialogTitle>
              <DialogDescription>
                {step === "send" ? "Step 2 of 2: the price and the words. " : ""}The fan pays in Telegram Stars to unlock it.
              </DialogDescription>
            </DialogHeader>

            {step === "loading" ? (
              <Loading className="py-10">Loading vault...</Loading>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && <Notice>{error}</Notice>}

                {step === "send" && selectedVaultItem ? (
                  <div className="flex items-center gap-3 rounded-xl border bg-card p-2">
                    <VaultPicture item={selectedVaultItem} className="h-20 w-20 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{selectedVaultItem.name}</p>
                      <p className="truncate text-sm text-muted-foreground">{chosenPath ? `In ${chosenPath}` : "No folder"}</p>
                      <VaultMarkLine mark={marks[String(selectedVaultItem.id)]} className="mt-0.5" />
                    </div>
                    <Button type="button" variant="outline" onClick={() => { setError(""); setStep("browse"); }}>Change</Button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {vaultError && <Notice onRetry={loadVault}>{vaultError}</Notice>}
                    <div className="flex items-end justify-between gap-2">
                      <Label htmlFor="locked-file">Photo or video from this device</Label>
                      {vaultItems.length > 0 && (
                        <Button type="button" variant="link" className="h-auto min-h-0 p-0 max-md:min-h-11" onClick={() => { setError(""); setStep("browse"); }}>
                          Choose from vault
                        </Button>
                      )}
                    </div>
                    <Input id="locked-file" ref={fileRef} type="file" accept="image/*,video/*"
                      onChange={e => setFile(e.target.files?.[0] || null)} />
                    {file && <p className="break-words text-xs text-muted-foreground">{file.name} ({mediaType}), {(file.size / 1024 / 1024).toFixed(1)} MB</p>}
                    {vaultLoaded && vaultItems.length === 0 && (
                      <p className="text-sm text-muted-foreground">
                        The vault for this account is empty. {!isAgency ? "Ask your agency to add items" : conversationAccountId ? <a href={`/accounts/${conversationAccountId}/vault`} className="font-medium text-brand underline underline-offset-2">Upload items to the vault</a> : "Upload items to the vault"}{" "}to pick from them here.
                      </p>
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
                  disabled={(step === "upload" ? !file : !selectedVaultItem) || sending}>
                  <Lock />
                  {sending ? "Sending..." : `Send for ${starsText(starCount)}`}
                </Button>
              </form>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
