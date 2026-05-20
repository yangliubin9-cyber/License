import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/Toast";
import {
  generateSigningKey,
  hardDeleteSigningKey,
  listSigningKeys,
  revokeSigningKey,
  rotateSigningKey,
} from "@/lib/api/signingKeys";
import { DeleteConfirmDialog } from "@/components/DeleteConfirmDialog";
import { useT } from "@/lib/i18n";
import type {
  GenerateSigningKeyBody,
  SigningAlgorithm,
  SigningKeyResponse,
} from "@/types/api";

// Option lists + ALGO_INFO are built per-render so labels can come from i18n.
const ALGO_KEYS = ["ed25519", "rsa2048", "rsa4096", "sm2"] as const;
type AlgoKey = (typeof ALGO_KEYS)[number];

const keysQueryKey = ["signing-keys", "list"] as const;

export default function SigningKeysListPage() {
  const t = useT();
  const [algorithm, setAlgorithm] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");

  const list = useQuery({
    queryKey: [...keysQueryKey, { algorithm, statusFilter }],
    queryFn: () =>
      listSigningKeys({
        algorithm: algorithm || undefined,
        status: statusFilter || undefined,
      }),
    placeholderData: (prev) => prev,
  });

  const ALGO_FILTER_ITEMS = [
    { value: "", label: t("signing_keys.placeholder.any_algo") },
    { value: "ed25519", label: "ed25519" },
    { value: "rsa2048", label: "rsa2048" },
    { value: "rsa4096", label: "rsa4096" },
    { value: "sm2", label: "sm2" },
  ];
  const STATUS_FILTER_ITEMS = [
    { value: "", label: t("signing_keys.placeholder.any_status") },
    { value: "active", label: t("status.active") },
    { value: "rotated", label: t("status.rotated") },
    { value: "revoked", label: t("status.revoked") },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("page.signing_keys.title")}</h1>
          <p className="mt-1 text-sm text-fg/60">{t("page.signing_keys.subtitle")}</p>
        </div>
        <GenerateKeyDialog />
      </div>

      <Card className="p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="key-algo">{t("signing_keys.filter.algorithm")}</Label>
            <Select
              id="key-algo"
              value={algorithm}
              onValueChange={setAlgorithm}
              items={ALGO_FILTER_ITEMS}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="key-status">{t("signing_keys.filter.status")}</Label>
            <Select
              id="key-status"
              value={statusFilter}
              onValueChange={setStatusFilter}
              items={STATUS_FILTER_ITEMS}
            />
          </div>
        </div>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-fg/60">
              <tr>
                <Th>{t("signing_keys.col.key_id")}</Th>
                <Th>{t("signing_keys.col.algorithm")}</Th>
                <Th>{t("signing_keys.col.status")}</Th>
                <Th>{t("signing_keys.col.created")}</Th>
                <Th>{t("signing_keys.col.activated")}</Th>
                <Th>{t("signing_keys.col.rotated")}</Th>
                <Th className="text-right">{t("signing_keys.col.actions")}</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.isLoading && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-fg/50">
                    {t("common.loading")}
                  </td>
                </tr>
              )}
              {list.isError && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-red-600">
                    {t("detail.toast.load_failed")}: {(list.error as Error).message}
                  </td>
                </tr>
              )}
              {list.data?.items.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-fg/50">
                    {t("signing_keys.empty.filtered")}
                  </td>
                </tr>
              )}
              {list.data?.items.map((row) => <KeyRow key={row.key_id} entry={row} />)}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Th({ children, className }: { children: React.ReactNode; className?: string }) {
  return <th className={`whitespace-nowrap px-5 py-3 font-medium ${className ?? ""}`}>{children}</th>;
}

function KeyRow({ entry }: { entry: SigningKeyResponse }) {
  const t = useT();
  const tone =
    entry.status === "active" ? "success" : entry.status === "rotated" ? "neutral" : "danger";
  return (
    <tr className="transition-soft hover:bg-muted/40">
      <td className="whitespace-nowrap px-5 py-3 font-mono text-xs">{entry.key_id}</td>
      <td className="whitespace-nowrap px-5 py-3 text-fg/80">{entry.algorithm}</td>
      <td className="whitespace-nowrap px-5 py-3">
        <Badge tone={tone}>{t(`status.${entry.status}`)}</Badge>
      </td>
      <td className="whitespace-nowrap px-5 py-3 text-fg/60">
        {new Date(entry.created_at).toLocaleDateString()}
      </td>
      <td className="whitespace-nowrap px-5 py-3 text-fg/60">
        {entry.activated_at ? new Date(entry.activated_at).toLocaleDateString() : "—"}
      </td>
      <td className="whitespace-nowrap px-5 py-3 text-fg/60">
        {entry.rotated_at ? new Date(entry.rotated_at).toLocaleDateString() : "—"}
      </td>
      <td className="whitespace-nowrap px-5 py-3 text-right">
        <div className="flex justify-end gap-2">
          <ViewPublicKeyDialog entry={entry} />
          {entry.status === "active" && <RotateButton keyId={entry.key_id} />}
          {entry.status !== "revoked" && <RevokeButton keyId={entry.key_id} />}
          <KeyDeleteButton entry={entry} />
        </div>
      </td>
    </tr>
  );
}

function GenerateKeyDialog() {
  const [open, setOpen] = React.useState(false);
  const [algorithm, setAlgorithm] = React.useState<SigningAlgorithm>("ed25519");
  const [activate, setActivate] = React.useState(true);
  const queryClient = useQueryClient();
  const toast = useToast();
  const t = useT();
  const mutation = useMutation({
    mutationFn: (body: GenerateSigningKeyBody) => generateSigningKey(body),
    onSuccess: (key) => {
      toast.show(t("signing_keys.toast.generated", { key_id: key.key_id.slice(0, 10) }), "success");
      queryClient.invalidateQueries({ queryKey: keysQueryKey });
      setOpen(false);
    },
    onError: (err) => toast.show(`${(err as Error).message}`, "error"),
  });

  const ALGO_GEN_ITEMS = [
    { value: "ed25519", label: t("issue.algo.ed25519_default") },
    { value: "rsa2048", label: "rsa2048" },
    { value: "rsa4096", label: "rsa4096" },
    { value: "sm2", label: t("issue.algo.sm2") },
  ];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>{t("page.signing_keys.generate")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{t("signing_keys.dialog.generate")}</DialogTitle>
        <DialogDescription>
          {t("dialog.desc.signing_keys")}
        </DialogDescription>
        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label>{t("signing_keys.filter.algorithm")}</Label>
            <Select
              value={algorithm}
              onValueChange={(v) => setAlgorithm(v as SigningAlgorithm)}
              items={ALGO_GEN_ITEMS}
            />
          </div>
          <AlgorithmInfo algorithm={algorithm} />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={activate}
              onChange={(e) => setActivate(e.target.checked)}
            />
            {t("signing_keys.dialog.activate_now")}
          </label>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <DialogClose asChild>
            <Button type="button" variant="secondary">
              {t("common.cancel")}
            </Button>
          </DialogClose>
          <Button
            type="button"
            onClick={() => mutation.mutate({ algorithm, activate })}
            disabled={mutation.isPending}
          >
            {mutation.isPending ? t("signing_keys.action.generating") : t("signing_keys.action.generate")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RotateButton({ keyId }: { keyId: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const t = useT();
  const mutation = useMutation({
    mutationFn: () => rotateSigningKey(keyId),
    onSuccess: (result) => {
      toast.show(t("signing_keys.toast.rotated", { key_id: result.new_key.key_id.slice(0, 10) }), "success");
      queryClient.invalidateQueries({ queryKey: keysQueryKey });
    },
    onError: (err) => toast.show(`${(err as Error).message}`, "error"),
  });
  return (
    <Button variant="secondary" size="sm" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
      {mutation.isPending ? t("signing_keys.action.rotating") : t("signing_keys.action.rotate")}
    </Button>
  );
}

function RevokeButton({ keyId }: { keyId: string }) {
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const queryClient = useQueryClient();
  const toast = useToast();
  const t = useT();
  const mutation = useMutation({
    mutationFn: () => revokeSigningKey(keyId, reason),
    onSuccess: () => {
      toast.show(t("api_keys.action.revoked"), "success");
      queryClient.invalidateQueries({ queryKey: keysQueryKey });
      setOpen(false);
    },
    onError: (err) => toast.show(`${(err as Error).message}`, "error"),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="danger" size="sm" onClick={() => setOpen(true)}>
        {t("common.revoke")}
      </Button>
      <DialogContent>
        <DialogTitle>{t("signing_keys.dialog.revoke")}</DialogTitle>
        <DialogDescription>
          {t("dialog.desc.revoke_signing_key")}
        </DialogDescription>
        <div className="mt-4 space-y-2">
          <Label>{t("field.reason_audit")}</Label>
          <Input
            placeholder={t("placeholder.revoke_reason")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <DialogClose asChild>
            <Button type="button" variant="secondary">
              {t("common.cancel")}
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant="danger"
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending}
          >
            {mutation.isPending ? t("signing_keys.action.revoking") : t("signing_keys.action.confirm_revoke")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AlgorithmInfo({ algorithm }: { algorithm: SigningAlgorithm }) {
  const t = useT();
  if (!ALGO_KEYS.includes(algorithm as AlgoKey)) return null;
  const name = t(`signing_keys.algo.${algorithm}.name`);
  const size = t(`signing_keys.algo.${algorithm}.size`);
  const speed = t(`signing_keys.algo.${algorithm}.speed`);
  const note = t(`signing_keys.algo.${algorithm}.note`);
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-fg/80">
      <div className="font-semibold text-fg">{name}</div>
      <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5">
        <span className="text-fg/55">{t("signing_keys.algo.size_label")}</span><span className="font-mono">{size}</span>
        <span className="text-fg/55">{t("signing_keys.algo.perf_label")}</span><span className="font-mono">{speed}</span>
      </div>
      <div className="mt-1.5 text-fg/65">{note}</div>
    </div>
  );
}

async function sha256Hex(b64: string): Promise<string> {
  const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const digest = await crypto.subtle.digest("SHA-256", raw);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()
    .match(/.{2}/g)!
    .join(":");
}

function ViewPublicKeyDialog({ entry }: { entry: SigningKeyResponse }) {
  const [open, setOpen] = React.useState(false);
  const [fingerprint, setFingerprint] = React.useState<string>("");
  const toast = useToast();
  const t = useT();
  React.useEffect(() => {
    if (!open) return;
    sha256Hex(entry.public_key_b64)
      .then(setFingerprint)
      .catch(() => setFingerprint(t("placeholder.fingerprint_unavailable")));
  }, [open, entry.public_key_b64, t]);

  const hasAlgoInfo = ALGO_KEYS.includes(entry.algorithm as AlgoKey);

  const download = () => {
    const blob = new Blob([entry.public_key_b64], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${entry.key_id}.${entry.algorithm}.pub.b64`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {t("signing_keys.action.view")}
      </Button>
      <DialogContent>
        <DialogTitle>{t("signing_keys.dialog.public_key")}</DialogTitle>
        <DialogDescription>
          {t("dialog.desc.public_key")}
        </DialogDescription>
        <div className="mt-4 space-y-3">
          <div className="text-xs text-fg/60">
            {t("field.key_id")}: <span className="font-mono">{entry.key_id}</span>
          </div>
          {hasAlgoInfo && <AlgorithmInfo algorithm={entry.algorithm as SigningAlgorithm} />}
          <div className="space-y-1">
            <Label>{t("field.sha256_fingerprint")}</Label>
            <div className="rounded-lg border border-border bg-muted/20 p-2 font-mono text-[11px] break-all text-fg/80">
              {fingerprint || t("common.computing")}
            </div>
          </div>
          <div className="space-y-1">
            <Label>{t("field.public_key_b64")}</Label>
            <pre className="max-h-56 overflow-auto rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs break-all">
              {entry.public_key_b64}
            </pre>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              navigator.clipboard
                .writeText(entry.public_key_b64)
                .then(() => toast.show(t("common.copied"), "success"))
                .catch(() => toast.show(t("common.copy_failed"), "error"))
            }
          >
            {t("action.copy")}
          </Button>
          <Button type="button" variant="secondary" onClick={download}>
            {t("action.download")}
          </Button>
          <DialogClose asChild>
            <Button type="button">{t("action.close")}</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function KeyDeleteButton({ entry }: { entry: SigningKeyResponse }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const t = useT();
  const [open, setOpen] = React.useState(false);
  const mutation = useMutation({
    mutationFn: () => hardDeleteSigningKey(entry.key_id),
    onSuccess: () => {
      toast.show(t("delete.toast.deleted"), "success");
      queryClient.invalidateQueries({ queryKey: keysQueryKey });
      setOpen(false);
    },
    onError: (err) => toast.show(`${t("delete.toast.failed")}: ${(err as Error).message}`, "error"),
  });
  return (
    <>
      <Button variant="danger" size="sm" onClick={() => setOpen(true)}>
        {t("delete.action")}
      </Button>
      <DeleteConfirmDialog
        open={open}
        onOpenChange={setOpen}
        cascadeWarningKey="delete.warning.signing_key"
        confirmField="key_id"
        confirmValue={entry.key_id}
        pending={mutation.isPending}
        onConfirm={() => mutation.mutate()}
      />
    </>
  );
}
