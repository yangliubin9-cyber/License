import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { useToast } from "@/components/ui/Toast";
import { ApiError } from "@/lib/api/client";
import {
  downloadLicense,
  getLicense,
  renewLicense,
  revokeLicense,
  unrevokeLicense,
} from "@/lib/api/licenses";
import { useT } from "@/lib/i18n";
import type { LicenseDetail } from "@/types/api";

export default function LicenseDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const t = useT();

  const detailKey = ["licenses", "detail", id] as const;
  const detail = useQuery<LicenseDetail, Error>({
    queryKey: detailKey,
    queryFn: () => getLicense(id),
    enabled: Boolean(id),
    retry: (failureCount, err) =>
      !(err instanceof ApiError && err.status === 404) && failureCount < 2,
  });

  const downloadMutation = useMutation({
    mutationFn: () => downloadLicense(id),
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${id}.forge`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.show(t("toast.license_downloaded"), "success");
    },
    onError: (err) => toast.show(t("toast.license_download_failed", { msg: (err as Error).message }), "error"),
  });

  const unrevokeMutation = useMutation({
    mutationFn: () => unrevokeLicense(id),
    onSuccess: () => {
      toast.show(t("toast.license_reactivated"), "success");
      queryClient.invalidateQueries({ queryKey: detailKey });
    },
    onError: (err) => toast.show(t("toast.license_unrevoke_failed", { msg: (err as Error).message }), "error"),
  });

  if (detail.isLoading) {
    return <div className="text-sm text-fg/60">{t("common.loading")}</div>;
  }
  if (detail.isError) {
    const status = detail.error instanceof ApiError ? detail.error.status : null;
    return (
      <div className="space-y-3">
        <div className="text-red-600">
          {status === 404
            ? t("detail.toast.not_found")
            : `${t("detail.toast.load_failed")}: ${(detail.error as Error).message}`}
        </div>
        <Button variant="secondary" onClick={() => navigate("/licenses")}>
          {t("detail.action.back_to_list")}
        </Button>
      </div>
    );
  }

  const lic = detail.data!;
  const expiresAt = new Date(lic.expires_at);
  const expired = expiresAt.getTime() < Date.now();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-widest text-fg/50">
            <Link to="/licenses" className="hover:underline">
              {t("detail.breadcrumb.licenses")}
            </Link>{" "}
            /
          </div>
          <h1 className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
            <span className="font-mono text-base text-fg/90">{lic.license_id}</span>
            <Badge tone={lic.revoked ? "danger" : expired ? "warning" : "success"}>
              {lic.revoked ? t("status.revoked") : expired ? t("status.expired") : t("status.active")}
            </Badge>
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => downloadMutation.mutate()}
            disabled={downloadMutation.isPending}
          >
            {downloadMutation.isPending ? t("action.downloading") : t("detail.action.download_forge")}
          </Button>
          <RenewDialog licenseId={lic.license_id} currentExpiresAt={lic.expires_at} />
          {lic.revoked ? (
            <Button
              variant="secondary"
              onClick={() => unrevokeMutation.mutate()}
              disabled={unrevokeMutation.isPending}
            >
              {unrevokeMutation.isPending ? t("action.reactivating") : t("action.reactivate")}
            </Button>
          ) : (
            <RevokeDialog licenseId={lic.license_id} />
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("license_detail.section.license")}</CardTitle>
        </CardHeader>
        <CardBody className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <Meta label={t("page.licenses.col.customer")} value={lic.customer_id} />
          <Meta label={t("page.licenses.col.product")} value={lic.product_id} />
          <Meta label={t("field.mode")} value={lic.mode} />
          <Meta label={t("field.scope")} value={lic.scope} />
          <Meta label={t("page.licenses.col.algorithm")} value={lic.algorithm} />
          <Meta label={t("field.binding")} value={lic.binding} />
          <Meta label={t("field.signing_key")} value={lic.signing_key_id} mono />
          <Meta label={t("field.bound_fingerprint")} value={lic.bound_fingerprint ?? t("common.dash")} mono />
          <Meta label={t("field.issued_at")} value={new Date(lic.issued_at).toLocaleString()} />
          <Meta label={t("field.expires_at")} value={expiresAt.toLocaleString()} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("license_detail.section.features_limits")}</CardTitle>
        </CardHeader>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <JsonBox title={t("field.features_short")} data={lic.features} />
          <JsonBox title={t("field.limits_short")} data={lic.limits} />
        </CardBody>
      </Card>
    </div>
  );
}

function Meta({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-fg/50">{label}</div>
      <div className={mono ? "mt-0.5 break-all font-mono text-xs" : "mt-0.5"}>{value}</div>
    </div>
  );
}

function JsonBox({ title, data }: { title: string; data: Record<string, unknown> }) {
  const t = useT();
  const empty = Object.keys(data ?? {}).length === 0;
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-fg/50">{title}</div>
      <pre className="mt-1 max-h-48 overflow-auto rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs">
        {empty ? t("common.empty_object") : JSON.stringify(data, null, 2)}
      </pre>
    </div>
  );
}

function RevokeDialog({ licenseId }: { licenseId: string }) {
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const queryClient = useQueryClient();
  const toast = useToast();
  const t = useT();
  const mutation = useMutation({
    mutationFn: () => revokeLicense(licenseId, reason),
    onSuccess: () => {
      toast.show(t("toast.license_revoked"), "success");
      queryClient.invalidateQueries({ queryKey: ["licenses", "detail", licenseId] });
      queryClient.invalidateQueries({ queryKey: ["licenses", "list"] });
      setOpen(false);
    },
    onError: (err) => toast.show(t("toast.license_revoke_failed", { msg: (err as Error).message }), "error"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="danger" onClick={() => setOpen(true)}>
        {t("action.revoke")}
      </Button>
      <DialogContent>
        <DialogTitle>{t("dialog.title.revoke_license")}</DialogTitle>
        <DialogDescription>
          {t("dialog.desc.revoke_license")}
        </DialogDescription>
        <div className="mt-4 space-y-2">
          <Label htmlFor="revoke-reason">{t("field.reason_audit")}</Label>
          <Input
            id="revoke-reason"
            placeholder={t("placeholder.revoke_reason_license")}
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
            {mutation.isPending ? t("action.revoking") : t("action.confirm_revoke")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RenewDialog({
  licenseId,
  currentExpiresAt,
}: {
  licenseId: string;
  currentExpiresAt: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [newDate, setNewDate] = React.useState(() => {
    const d = new Date(currentExpiresAt);
    d.setUTCFullYear(d.getUTCFullYear() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [revokeOld, setRevokeOld] = React.useState(true);
  const navigate = useNavigate();
  const toast = useToast();
  const t = useT();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () =>
      renewLicense(licenseId, {
        expires_at: new Date(`${newDate}T23:59:59Z`).toISOString(),
        revoke_old: revokeOld,
      }),
    onSuccess: (renewed) => {
      toast.show(t("toast.license_renewed", { id: renewed.new_license_id.slice(0, 8) }), "success");
      queryClient.invalidateQueries({ queryKey: ["licenses", "list"] });
      setOpen(false);
      navigate(`/licenses/${renewed.new_license_id}`);
    },
    onError: (err) => toast.show(t("toast.license_renew_failed", { msg: (err as Error).message }), "error"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {t("action.renew")}
      </Button>
      <DialogContent>
        <DialogTitle>{t("dialog.title.renew_license")}</DialogTitle>
        <DialogDescription>
          {t("dialog.desc.renew_license")}
        </DialogDescription>
        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="renew-date">{t("field.new_expiry_utc")}</Label>
            <Input
              id="renew-date"
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={revokeOld}
              onChange={(e) => setRevokeOld(e.target.checked)}
            />
            {t("license_detail.dialog.revoke_old_checkbox")}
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
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending}
          >
            {mutation.isPending ? t("action.renewing") : t("action.renew")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
