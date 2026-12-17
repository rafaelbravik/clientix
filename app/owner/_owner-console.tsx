"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useT } from "@/hooks/i18n/useT";
import { copyToClipboard } from "@/lib/clipboard";
import { randomId } from "@/lib/random-id";
import {
  DURACAO_TESTE_CLOUD_PADRAO_DIAS,
  DURACOES_TESTE_CLOUD_DIAS,
  fimDoTesteCloud,
  type DuracaoTesteCloudDias,
} from "@/lib/tenant/trial-period";
import { OwnerSubscriptionManager } from "./_subscription-manager";

type Tenant = { id: string; slug: string; display_name: string };
type PlanOffer = {
  slug: "standard" | "pro" | "enterprise";
  name: string;
  active: boolean;
  version: number;
  monthly_price_cents: number | null;
  annual_price_cents: number | null;
};
const PLANOS_FALLBACK: PlanOffer[] = [
  {
    slug: "standard",
    name: "Essencial",
    active: true,
    version: 1,
    monthly_price_cents: null,
    annual_price_cents: null,
  },
  {
    slug: "pro",
    name: "Profissional",
    active: true,
    version: 1,
    monthly_price_cents: null,
    annual_price_cents: null,
  },
  {
    slug: "enterprise",
    name: "Escala",
    active: true,
    version: 1,
    monthly_price_cents: null,
    annual_price_cents: null,
  },
];
type Invitation = { accept_url?: string; email_dispatched?: boolean; expires_at?: string };
type OwnerApiPayload = {
  data?:
    | {
        id?: string;
        slug?: string;
        display_name?: string;
        invitation?: Invitation;
        owner_invitation?: Invitation | null;
      }
    | Tenant[];
  error?: { message?: string };
};

type Feedback = { kind: "success" | "error"; message: string } | null;

function dataLocal(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function defaultPeriodEnd(interval: "monthly" | "annual" | "custom"): string {
  const date = new Date();
  if (interval === "annual") date.setFullYear(date.getFullYear() + 1);
  else date.setMonth(date.getMonth() + 1);
  return dataLocal(date);
}

function precoSugeridoDoCatalogo(
  plans: PlanOffer[],
  slug: PlanOffer["slug"] | "",
  interval: "monthly" | "annual" | "custom",
): string {
  const plan = plans.find((item) => item.slug === slug);
  const cents =
    interval === "monthly"
      ? plan?.monthly_price_cents
      : interval === "annual"
        ? plan?.annual_price_cents
        : null;
  return cents === null || cents === undefined ? "" : (cents / 100).toFixed(2);
}

export function OwnerConsole({ ownerEmail }: { ownerEmail: string }) {
  const t = useT();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState("");
  const [planCatalog, setPlanCatalog] = useState<PlanOffer[]>([]);
  const [planCatalogLoaded, setPlanCatalogLoaded] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [slug, setSlug] = useState("");
  const [plan, setPlan] = useState<"standard" | "pro" | "enterprise" | "">("");
  const [billingInterval, setBillingInterval] = useState<"monthly" | "annual" | "custom">(
    "monthly",
  );
  const [subscriptionAmount, setSubscriptionAmount] = useState("");
  const [periodEndsAt, setPeriodEndsAt] = useState(defaultPeriodEnd("monthly"));
  const [trialDays, setTrialDays] = useState<DuracaoTesteCloudDias | "none">(
    DURACAO_TESTE_CLOUD_PADRAO_DIAS,
  );
  const [tenantOwnerEmail, setTenantOwnerEmail] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"viewer" | "agent" | "manager" | "admin">("agent");
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [ownerInvitation, setOwnerInvitation] = useState<Invitation | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  useEffect(() => {
    let active = true;
    async function loadPlanCatalog() {
      try {
        const response = await fetch("/api/v1/admin/plans", { cache: "no-store" });
        const payload = (await response.json()) as { data?: PlanOffer[] };
        if (active && response.ok && payload.data) {
          setPlanCatalog(payload.data.filter((item) => item.active));
          setPlanCatalogLoaded(true);
        }
      } catch {
        // The fixed slugs remain available if the local catalog cannot load.
      }
    }
    void loadPlanCatalog();
    return () => {
      active = false;
    };
  }, []);

  async function readPayload(response: Response): Promise<OwnerApiPayload> {
    try {
      return (await response.json()) as OwnerApiPayload;
    } catch {
      return {};
    }
  }

  async function loadTenants() {
    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/v1/admin/tenants?limit=100", { cache: "no-store" });
      const payload = await readPayload(response);
      if (!response.ok || !Array.isArray(payload.data)) {
        setFeedback({
          kind: "error",
          message: payload.error?.message ?? "Não foi possível carregar as empresas.",
        });
        return;
      }
      const items = payload.data as Tenant[];
      setTenants(items);
      setSelectedTenantId((current) =>
        items.some((tenant) => tenant.id === current) ? current : (items[0]?.id ?? ""),
      );
    } catch {
      setFeedback({ kind: "error", message: "Não foi possível falar com o servidor." });
    } finally {
      setBusy(false);
    }
  }

  async function createTenant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!plan) {
      setFeedback({ kind: "error", message: "Selecione um plano para esta empresa." });
      return;
    }
    const normalizedAmount = subscriptionAmount.trim().replace(",", ".");
    const parsedAmount = normalizedAmount === "" ? null : Number(normalizedAmount);
    if (
      parsedAmount !== null &&
      (!Number.isFinite(parsedAmount) || parsedAmount < 0 || parsedAmount > 9_999_999_999)
    ) {
      setFeedback({ kind: "error", message: "Informe um preço válido." });
      return;
    }
    const periodStart = new Date();
    const testEnd = trialDays === "none" ? null : fimDoTesteCloud(periodStart, trialDays);
    const periodEnd = testEnd ?? new Date(periodEndsAt);
    if (!Number.isFinite(periodEnd.getTime()) || periodEnd <= periodStart) {
      setFeedback({
        kind: "error",
        message: "O período da assinatura precisa terminar no futuro.",
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    setOwnerInvitation(null);
    try {
      const response = await fetch("/api/v1/admin/tenants", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": randomId(),
        },
        body: JSON.stringify({
          display_name: displayName,
          slug,
          plan,
          owner_email: tenantOwnerEmail,
          subscription: {
            status: testEnd ? "trialing" : "active",
            billing_interval: billingInterval,
            price_cents: parsedAmount === null ? null : Math.round(parsedAmount * 100),
            currency: "BRL",
            current_period_starts_at: periodStart.toISOString(),
            current_period_ends_at: periodEnd.toISOString(),
            trial_ends_at: testEnd?.toISOString() ?? null,
            cancel_at_period_end: false,
          },
        }),
      });
      const payload = await readPayload(response);
      if (!response.ok || !payload.data || Array.isArray(payload.data)) {
        setFeedback({
          kind: "error",
          message: payload.error?.message ?? "Não foi possível criar a empresa.",
        });
        return;
      }
      const created: Tenant = {
        id: payload.data.id ?? "",
        slug: payload.data.slug ?? slug,
        display_name: payload.data.display_name ?? displayName,
      };
      if (created.id) {
        setTenants((current) => [created, ...current.filter((tenant) => tenant.id !== created.id)]);
        setSelectedTenantId(created.id);
      }
      setOwnerInvitation(payload.data.owner_invitation ?? null);
      setDisplayName("");
      setSlug("");
      setPlan("");
      setTenantOwnerEmail("");
      setFeedback({ kind: "success", message: `Empresa ${created.display_name} criada.` });
    } catch {
      setFeedback({ kind: "error", message: "Não foi possível falar com o servidor." });
    } finally {
      setBusy(false);
    }
  }

  async function inviteUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTenantId) {
      setFeedback({
        kind: "error",
        message: "Crie ou selecione uma empresa antes de convidar alguém.",
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    setInviteUrl(null);
    try {
      const response = await fetch("/api/v1/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organization_id: selectedTenantId,
          email: inviteEmail,
          role: inviteRole,
        }),
      });
      const payload = await readPayload(response);
      if (!response.ok || !payload.data || Array.isArray(payload.data)) {
        setFeedback({
          kind: "error",
          message: payload.error?.message ?? "Não foi possível criar o convite.",
        });
        return;
      }
      const invitation = payload.data.invitation;
      if (invitation?.accept_url) setInviteUrl(invitation.accept_url);
      setInviteEmail("");
      setFeedback({
        kind: "success",
        message: invitation?.email_dispatched
          ? "Convite enviado. A vaga será consumida quando a pessoa aceitar."
          : "Convite criado. A vaga será consumida quando a pessoa aceitar.",
      });
    } catch {
      setFeedback({ kind: "error", message: "Não foi possível falar com o servidor." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm font-medium text-muted-foreground">{ownerEmail}</p>
        <h1 className="text-3xl font-semibold tracking-tight">{t("Painel do proprietário")}</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {t(
            "Crie empresas nesta instalação e convide usuários dentro do limite do plano e da licença. Gerencie a licença local em",
          )}{" "}
          <a className="underline" href="/admin/license">
            {t("Licença")}
          </a>
          .
        </p>
      </header>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-5">
        <div>
          <h2 className="text-lg font-semibold">{t("Integrações desta instalação")}</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t(
              "Cadastre aqui as credenciais dos aplicativos. Elas ficam disponíveis para todas as empresas desta instalação; cada empresa conecta suas próprias contas.",
            )}
          </p>
        </div>
        <Link
          href="/owner/integracoes"
          className="inline-flex min-h-10 items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          {t("Gerenciar integrações")}
        </Link>
      </section>
      <section aria-labelledby="owner-tenants-title" className="space-y-4 rounded-lg border p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="owner-tenants-title" className="text-xl font-semibold">
              Empresas
            </h2>
            <p className="text-sm text-muted-foreground">
              {t("A criação respeita o limite global da licença.")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadTenants()}
            disabled={busy}
            className="rounded-md border px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            Atualizar empresas
          </button>
        </div>
        <ul aria-label={t("Empresas desta instalação")} className="space-y-2">
          {tenants.map((tenant) => (
            <li key={tenant.id} className="rounded-md bg-muted/50 px-3 py-2 text-sm">
              <span className="font-medium">{tenant.display_name}</span>{" "}
              <span className="text-muted-foreground">({tenant.slug})</span>
            </li>
          ))}
        </ul>
        <form onSubmit={createTenant} className="grid gap-4 sm:grid-cols-2">
          <h3 className="text-base font-semibold sm:col-span-2">Criar empresa</h3>
          <label className="grid gap-1 text-sm">
            Nome da empresa
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              minLength={2}
              maxLength={120}
              required
              className="rounded-md border bg-background px-3 py-2"
            />
          </label>
          <label className="grid gap-1 text-sm">
            Identificador
            <input
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              pattern="[a-z0-9-]+"
              minLength={2}
              maxLength={40}
              required
              className="rounded-md border bg-background px-3 py-2"
            />
          </label>
          <label className="grid gap-1 text-sm">
            Plano
            <select
              value={plan}
              onChange={(event) => {
                const nextPlan = event.target.value as typeof plan;
                setPlan(nextPlan);
                setSubscriptionAmount(
                  precoSugeridoDoCatalogo(planCatalog, nextPlan, billingInterval),
                );
              }}
              required
              className="rounded-md border bg-background px-3 py-2"
            >
              <option value="" disabled>
                {t("Selecione um plano")}
              </option>
              {planCatalogLoaded && planCatalog.length === 0 ? (
                <option value="" disabled>
                  {t("Nenhum plano ativo. Reative um plano em Administração > Planos.")}
                </option>
              ) : (
                (planCatalogLoaded ? planCatalog : PLANOS_FALLBACK).map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.name} · {item.slug} · v{item.version}
                  </option>
                ))
              )}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            {t("Ciclo de cobrança")}
            <select
              value={billingInterval}
              onChange={(event) => {
                const next = event.target.value as typeof billingInterval;
                setBillingInterval(next);
                setPeriodEndsAt(defaultPeriodEnd(next));
                setSubscriptionAmount(precoSugeridoDoCatalogo(planCatalog, plan, next));
              }}
              className="rounded-md border bg-background px-3 py-2"
            >
              <option value="monthly">{t("Mensal")}</option>
              <option value="annual">{t("Anual")}</option>
              <option value="custom">{t("Personalizado")}</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            {t("Preço acordado (R$)")}
            <span className="text-xs text-muted-foreground">
              {t(
                "O preço do catálogo é uma sugestão editável; registre o valor combinado com a empresa.",
              )}
            </span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={subscriptionAmount}
              onChange={(event) => setSubscriptionAmount(event.target.value)}
              placeholder={t("Não informado")}
              className="rounded-md border bg-background px-3 py-2"
            />
          </label>
          <label className="grid gap-1 text-sm">
            {t("Período de teste")}
            <select
              value={trialDays}
              onChange={(event) => {
                const value = event.target.value;
                setTrialDays(value === "none" ? "none" : (Number(value) as DuracaoTesteCloudDias));
              }}
              className="rounded-md border bg-background px-3 py-2"
            >
              {DURACOES_TESTE_CLOUD_DIAS.map((days) => (
                <option key={days} value={days}>
                  {days} {t("dias")}
                  {days === DURACAO_TESTE_CLOUD_PADRAO_DIAS ? ` · ${t("Padrão")}` : ""}
                </option>
              ))}
              <option value="none">{t("Sem teste — assinatura ativa")}</option>
            </select>
          </label>
          {trialDays === "none" ? (
            <label className="grid gap-1 text-sm">
              {t("Período válido até")}
              <input
                type="datetime-local"
                value={periodEndsAt}
                onChange={(event) => setPeriodEndsAt(event.target.value)}
                required
                className="rounded-md border bg-background px-3 py-2"
              />
            </label>
          ) : (
            <p className="self-end text-xs text-muted-foreground">
              {t(
                "O teste começa quando a empresa é criada e o convite do administrador é emitido.",
              )}
            </p>
          )}
          <p className="text-xs text-muted-foreground sm:col-span-2">
            {trialDays === "none"
              ? t("A empresa começa com assinatura ativa. O pagamento continua manual.")
              : t(
                  "Ao fim do teste, o proprietário atualiza o status e o período conforme o acordo. Não há cobrança automática.",
                )}
          </p>
          <label className="grid gap-1 text-sm">
            E-mail do administrador inicial
            <input
              type="email"
              value={tenantOwnerEmail}
              onChange={(event) => setTenantOwnerEmail(event.target.value)}
              maxLength={254}
              required
              className="rounded-md border bg-background px-3 py-2"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50 sm:col-span-2"
          >
            Criar empresa
          </button>
        </form>
        {ownerInvitation?.accept_url && (
          <div className="space-y-3 rounded-md border p-4">
            <p role="status" className="text-sm">
              {ownerInvitation.email_dispatched
                ? t("Convite enviado por e-mail.")
                : t(
                    "O envio por e-mail não foi confirmado. Copie o link e compartilhe com o responsável.",
                  )}
            </p>
            <label className="grid gap-1 text-sm">
              {t("Link do convite")}
              <input
                type="url"
                readOnly
                value={ownerInvitation.accept_url}
                className="w-full rounded-md border bg-background px-3 py-2"
              />
            </label>
            {ownerInvitation.expires_at && (
              <p className="text-sm text-muted-foreground">
                {t("Válido até")} {new Date(ownerInvitation.expires_at).toLocaleString()}.
              </p>
            )}
            <button
              type="button"
              onClick={async () => {
                const copied = await copyToClipboard(ownerInvitation.accept_url!);
                setFeedback(
                  copied
                    ? { kind: "success", message: t("Link do convite copiado.") }
                    : {
                        kind: "error",
                        message: t("Não foi possível copiar — selecione e copie manualmente."),
                      },
                );
              }}
              className="rounded-md border px-4 py-2 text-sm font-medium"
            >
              {t("Copiar convite")}
            </button>
          </div>
        )}
      </section>

      <section aria-labelledby="owner-users-title" className="space-y-4 rounded-lg border p-5">
        <div>
          <h2 id="owner-users-title" className="text-xl font-semibold">
            {t("Usuários e vagas")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("O convite reserva uma vaga quando for aceito, conforme o plano da empresa.")}
          </p>
        </div>
        <form onSubmit={inviteUser} className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1 text-sm sm:col-span-2">
            Empresa
            <select
              value={selectedTenantId}
              onChange={(event) => setSelectedTenantId(event.target.value)}
              required
              className="rounded-md border bg-background px-3 py-2"
            >
              <option value="">Selecione uma empresa</option>
              {tenants.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>
                  {tenant.display_name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            {t("E-mail do usuário")}
            <input
              type="email"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              maxLength={254}
              required
              className="rounded-md border bg-background px-3 py-2"
            />
          </label>
          <label className="grid gap-1 text-sm">
            Papel na empresa
            <select
              value={inviteRole}
              onChange={(event) => setInviteRole(event.target.value as typeof inviteRole)}
              className="rounded-md border bg-background px-3 py-2"
            >
              <option value="viewer">Visualizador</option>
              <option value="agent">Atendente</option>
              <option value="manager">Gerente</option>
              <option value="admin">Administrador</option>
            </select>
          </label>
          <button
            type="submit"
            disabled={busy || tenants.length === 0}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50 sm:col-span-2"
          >
            Criar convite
          </button>
        </form>
        {inviteUrl && (
          <p className="text-sm break-all">
            <a className="underline" href={inviteUrl}>
              {t("Abrir convite para aceitar a vaga")}
            </a>
          </p>
        )}
      </section>

      <section className="space-y-3">
        <label className="grid max-w-xl gap-1 text-sm">
          {t("Empresa para assinatura")}
          <select
            value={selectedTenantId}
            onChange={(event) => setSelectedTenantId(event.target.value)}
            className="rounded-md border bg-background px-3 py-2"
          >
            <option value="">{t("Selecione uma empresa")}</option>
            {tenants.map((tenant) => (
              <option key={tenant.id} value={tenant.id}>
                {tenant.display_name}
              </option>
            ))}
          </select>
        </label>
        <OwnerSubscriptionManager organizationId={selectedTenantId} />
      </section>

      {feedback && (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          className={
            feedback.kind === "error" ? "text-sm text-destructive" : "text-sm text-foreground"
          }
        >
          {feedback.message}
        </p>
      )}
    </div>
  );
}
