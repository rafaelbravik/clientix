"use client";

import { useEffect, useState } from "react";
import { LicensingNav } from "@/components/admin/licensing/LicensingNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type PlanKey = "standard" | "pro" | "enterprise";

interface ResellerPlan {
  plan: PlanKey;
  slug: "reseller_start" | "reseller_pro" | "white_label";
  display_name: string;
  annual_price_cents: number | string | null;
  max_tenants_limit: number | null;
  resale_allowed: boolean;
  white_label: boolean;
  updated_by: string | null;
  updated_at: string;
}

interface PlanForm {
  annualPrice: string;
  tenantLimit: string;
}

interface ApiResponse<T> {
  data?: T;
  error?: { message?: string };
}

async function fetchResellerPlans(): Promise<ResellerPlan[]> {
  const response = await fetch("/api/v1/admin/licensing/plans", { cache: "no-store" });
  const json = (await response.json()) as ApiResponse<ResellerPlan[]>;
  if (!response.ok || !json.data)
    throw new Error(json.error?.message || "Não foi possível carregar os planos de revenda.");
  return json.data;
}

function formsForPlans(plans: ResellerPlan[]): Partial<Record<PlanKey, PlanForm>> {
  return Object.fromEntries(
    plans.map((plan) => [
      plan.plan,
      {
        annualPrice: asPriceInput(plan.annual_price_cents),
        tenantLimit: plan.max_tenants_limit === null ? "" : String(plan.max_tenants_limit),
      },
    ]),
  );
}

function asPriceInput(value: ResellerPlan["annual_price_cents"]): string {
  if (value === null) return "";
  const cents = Number(value);
  return Number.isSafeInteger(cents) ? (cents / 100).toFixed(2).replace(".", ",") : "";
}

function asPriceCents(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = trimmed.includes(",") ? trimmed.replace(/\./g, "").replace(",", ".") : trimmed;
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return Number.NaN;
  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount < 0) return Number.NaN;
  return Math.round(amount * 100);
}

function formatCurrency(value: ResellerPlan["annual_price_cents"]): string {
  if (value === null) return "Preço a definir";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(value) / 100,
  );
}

export default function ResellerPlanCatalogPage() {
  const [plans, setPlans] = useState<ResellerPlan[]>([]);
  const [forms, setForms] = useState<Partial<Record<PlanKey, PlanForm>>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<PlanKey | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    void fetchResellerPlans()
      .then((loadedPlans) => {
        if (!active) return;
        setPlans(loadedPlans);
        setForms(formsForPlans(loadedPlans));
      })
      .catch((caught) => {
        if (active)
          setError(caught instanceof Error ? caught.message : "Falha ao carregar os planos.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function updateForm(plan: PlanKey, field: keyof PlanForm, value: string) {
    setForms((current) => ({
      ...current,
      [plan]: { ...current[plan], [field]: value },
    }));
  }

  async function savePlan(plan: ResellerPlan) {
    const form = forms[plan.plan];
    if (!form) return;
    setError("");
    setNotice("");

    const annualPriceCents = asPriceCents(form.annualPrice);
    const tenantLimit = plan.plan === "enterprise" ? null : Number(form.tenantLimit.trim());
    if (
      (annualPriceCents === null && !plan.white_label) ||
      (annualPriceCents !== null &&
        (!Number.isSafeInteger(annualPriceCents) || annualPriceCents < 0)) ||
      (plan.plan !== "enterprise" &&
        (tenantLimit === null ||
          !Number.isInteger(tenantLimit) ||
          tenantLimit < 1 ||
          tenantLimit > 1_000_000))
    ) {
      setError("Informe um preço anual válido e uma capacidade inteira maior que zero.");
      return;
    }

    setSaving(plan.plan);
    try {
      const response = await fetch("/api/v1/admin/licensing/plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: plan.plan,
          annual_price_cents: annualPriceCents,
          max_tenants_limit: tenantLimit,
        }),
      });
      const json = (await response.json()) as ApiResponse<ResellerPlan>;
      if (!response.ok || !json.data)
        throw new Error(json.error?.message || "Não foi possível salvar este plano.");
      setNotice(plan.display_name + " atualizado.");
      const loadedPlans = await fetchResellerPlans();
      setPlans(loadedPlans);
      setForms(formsForPlans(loadedPlans));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Falha ao salvar o plano.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <LicensingNav />
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Planos de revenda</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Configure os valores anuais de referência das licenças de instalação. Eles são usados como
          sugestão na cobrança manual; cada cobrança já registrada mantém o valor contratado.
        </p>
      </header>

      <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
        <p className="font-semibold">Custos da instalação são do revendedor</p>
        <p className="mt-1 text-muted-foreground">
          VPS, domínio, hospedagem, backups e serviços externos — como e-mail, WhatsApp/API e
          provedores de IA — não estão incluídos na licença Clientix. O revendedor contrata e paga
          esses serviços.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-emerald-600/30 bg-emerald-600/5 p-3 text-sm"
        >
          {notice}
        </p>
      )}

      {loading ? (
        <p
          role="status"
          className="rounded-xl border p-8 text-center text-sm text-muted-foreground"
        >
          Carregando planos…
        </p>
      ) : plans.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-sm text-muted-foreground">
          O catálogo ainda não está disponível. Aplique a atualização do Control Plane e tente
          novamente.
        </p>
      ) : (
        <section className="grid gap-4 lg:grid-cols-3">
          {plans.map((plan) => {
            const form = forms[plan.plan];
            if (!form) return null;
            return (
              <article
                key={plan.plan}
                className="flex flex-col gap-4 rounded-xl border bg-card p-5"
              >
                <div>
                  <h2 className="text-lg font-semibold">{plan.display_name}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {plan.white_label
                      ? "Marca própria e empresas sem limite comercial."
                      : "Licença de revenda com capacidade de até " +
                        plan.max_tenants_limit +
                        " empresas."}
                  </p>
                </div>

                <label className="space-y-1.5 text-sm font-medium">
                  Referência atual
                  <span className="block text-lg font-semibold">
                    {formatCurrency(plan.annual_price_cents)} / ano
                  </span>
                </label>

                <label className="space-y-1.5 text-sm font-medium">
                  Preço anual de referência (R$)
                  <Input
                    inputMode="decimal"
                    value={form.annualPrice}
                    onChange={(event) => updateForm(plan.plan, "annualPrice", event.target.value)}
                    placeholder={plan.white_label ? "Definir preço premium" : "0,00"}
                    aria-label={"Preço anual de " + plan.display_name}
                  />
                  <span className="block text-xs font-normal text-muted-foreground">
                    {plan.white_label
                      ? "Deixe vazio enquanto o preço White Label não estiver definido. Quando preencher, deve superar o Revenda Pro."
                      : "Valor fixo anual do nível; a quantidade escolhida dentro do limite não altera esta referência."}
                  </span>
                </label>

                {plan.white_label ? (
                  <div className="rounded-md bg-muted/40 p-3 text-sm">
                    <span className="font-medium">Capacidade: </span>
                    Ilimitada
                  </div>
                ) : (
                  <label className="space-y-1.5 text-sm font-medium">
                    Capacidade máxima por licença
                    <Input
                      type="number"
                      min="1"
                      max="1000000"
                      step="1"
                      value={form.tenantLimit}
                      onChange={(event) => updateForm(plan.plan, "tenantLimit", event.target.value)}
                      required
                      aria-label={"Capacidade máxima de " + plan.display_name}
                    />
                    <span className="block text-xs font-normal text-muted-foreground">
                      O limite configurado aqui é o teto. Na emissão, escolha quantas empresas a
                      licença incluirá.
                    </span>
                  </label>
                )}

                <div className="mt-auto border-t pt-4">
                  <Button
                    type="button"
                    className="w-full"
                    disabled={saving !== null}
                    onClick={() => void savePlan(plan)}
                  >
                    {saving === plan.plan ? "Salvando…" : "Salvar plano"}
                  </Button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      <p className="text-xs text-muted-foreground">
        O preço indicado é uma referência da licença anual de uma instalação self-hosted. A
        infraestrutura e a operação das empresas atendidas ficam a cargo do revendedor.
      </p>
    </main>
  );
}
