import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';

type PlanTier = 'bronze' | 'prata' | 'ouro' | 'platinum';
type SubscriptionStatus = 'active' | 'past_due' | 'canceled' | 'unpaid';
type GatewayProvider = 'asaas' | 'mercadopago' | 'stripe' | 'custom';

interface PlanSpec {
  id: PlanTier;
  name: string;
  priceMonthly: number;
  priceCents: number;
  maxActiveProjects: number;
  maxArchivedProjects: number;
  maxManagers: number;
  maxBuilders: number;
  maxClients: number;
  maxVisitors: number;
}

const SERVER_PLAN_SPECS: Record<PlanTier, PlanSpec> = {
  bronze: {
    id: 'bronze',
    name: 'Plano Bronze',
    priceMonthly: 89.9,
    priceCents: 8990,
    maxActiveProjects: 1,
    maxArchivedProjects: 1,
    maxManagers: 1,
    maxBuilders: 1,
    maxClients: 1,
    maxVisitors: 1,
  },
  prata: {
    id: 'prata',
    name: 'Plano Prata',
    priceMonthly: 149.9,
    priceCents: 14990,
    maxActiveProjects: 3,
    maxArchivedProjects: 3,
    maxManagers: 1,
    maxBuilders: 2,
    maxClients: 3,
    maxVisitors: 1,
  },
  ouro: {
    id: 'ouro',
    name: 'Plano Ouro',
    priceMonthly: 299.99,
    priceCents: 29999,
    maxActiveProjects: 10,
    maxArchivedProjects: 10,
    maxManagers: 2,
    maxBuilders: 5,
    maxClients: 10,
    maxVisitors: 1,
  },
  platinum: {
    id: 'platinum',
    name: 'Plano Platinum',
    priceMonthly: 999.99,
    priceCents: 99999,
    maxActiveProjects: 50,
    maxArchivedProjects: 50,
    maxManagers: 2,
    maxBuilders: 10,
    maxClients: 50,
    maxVisitors: 1,
  },
};

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !serviceKey) {
    return null;
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function normalizePlanTier(raw: unknown, amountReais?: number): PlanTier | null {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase();
    if (clean === 'bronze' || clean === 'prata' || clean === 'ouro' || clean === 'platinum') {
      return clean;
    }
    if (clean.includes('platinum')) return 'platinum';
    if (clean.includes('ouro') || clean.includes('gold')) return 'ouro';
    if (clean.includes('prata') || clean.includes('silver')) return 'prata';
    if (clean.includes('bronze')) return 'bronze';
  }
  if (typeof amountReais === 'number' && Number.isFinite(amountReais)) {
    if (Math.abs(amountReais - 999.99) < 1) return 'platinum';
    if (Math.abs(amountReais - 299.99) < 1) return 'ouro';
    if (Math.abs(amountReais - 149.9) < 1) return 'prata';
    if (Math.abs(amountReais - 89.9) < 1) return 'bronze';
  }
  return null;
}

const VISITANTE_PREMIUM_SPEC = {
  id: 'visitante_premium' as const,
  name: 'Visitante Premium (Classificados)',
  priceMonthly: 39.9,
  priceCents: 3990,
};

function verifyStripeSignature(rawBody: Buffer, sigHeader: string | undefined, secret: string): boolean {
  if (!sigHeader || !secret) return false;
  const parts = sigHeader.split(',').reduce<Record<string, string>>((acc, item) => {
    const [k, v] = item.split('=');
    if (k && v) acc[k.trim()] = v.trim();
    return acc;
  }, {});
  const timestamp = parts.t;
  const signature = parts.v1;
  if (!timestamp || !signature) return false;
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    return false;
  }
  const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
  const expected = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
  return safeTimingEqual(expected, signature);
}

function verifyMercadoPagoSignature(req: Request, rawBody: Buffer, secret: string): boolean {
  const direct = req.header('x-webhook-secret');
  if (direct && safeTimingEqual(direct, secret)) return true;

  const sigHeader = req.header('x-signature');
  if (!sigHeader) return false;
  const parts = sigHeader.split(',').reduce<Record<string, string>>((acc, item) => {
    const [k, v] = item.split('=');
    if (k && v) acc[k.trim()] = v.trim();
    return acc;
  }, {});
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;
  const requestId = req.header('x-request-id') || '';
  let dataId = '';
  try {
    const parsed = JSON.parse(rawBody.toString('utf8')) as { data?: { id?: string | number } };
    if (parsed?.data?.id !== undefined) dataId = String(parsed.data.id);
  } catch {
    // ignore parse failure
  }
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  return safeTimingEqual(expected, v1);
}

interface NormalizedWebhookEvent {
  eventId: string;
  provider: GatewayProvider;
  eventType: string;
  workspaceId: string;
  planTier: PlanTier | null;
  targetStatus: SubscriptionStatus | null;
  externalCustomerId?: string;
  externalSubscriptionId?: string;
  periodDays: number;
}

function normalizeWebhookPayload(body: Record<string, any>): NormalizedWebhookEvent {
  // 1. Asaas format
  if (typeof body.event === 'string' && (body.payment || body.subscription)) {
    const eventType = body.event as string;
    const payment = body.payment || {};
    const sub = body.subscription || {};
    const refRaw = payment.externalReference || sub.externalReference || '';
    const [wsPart, tierPart] = String(refRaw).split(':');
    const amount = Number(payment.value ?? sub.value ?? 0);
    const planTier = normalizePlanTier(tierPart || payment.description || sub.description, amount);

    let targetStatus: SubscriptionStatus | null = null;
    if (eventType === 'PAYMENT_CONFIRMED' || eventType === 'PAYMENT_RECEIVED') {
      targetStatus = 'active';
    } else if (eventType === 'PAYMENT_OVERDUE') {
      targetStatus = 'past_due';
    } else if (eventType === 'SUBSCRIPTION_DELETED' || eventType === 'SUBSCRIPTION_INACTIVATED') {
      targetStatus = 'canceled';
    }

    return {
      eventId: String(body.id || `asaas_${payment.id || sub.id || Date.now()}_${eventType}`),
      provider: 'asaas',
      eventType,
      workspaceId: wsPart?.trim() || 'default',
      planTier,
      targetStatus,
      externalCustomerId: payment.customer || sub.customer,
      externalSubscriptionId: payment.subscription || sub.id,
      periodDays: 30,
    };
  }

  // 2. Stripe format
  if (typeof body.type === 'string' && body.data?.object) {
    const eventType = body.type as string;
    const obj = body.data.object;
    const meta = obj.metadata || obj.subscription_details?.metadata || {};
    const amount = typeof obj.amount_paid === 'number' ? obj.amount_paid / 100 : undefined;
    const planTier = normalizePlanTier(meta.plan_tier || meta.planTier, amount);

    let targetStatus: SubscriptionStatus | null = null;
    if (eventType === 'invoice.paid' || eventType === 'checkout.session.completed') {
      targetStatus = 'active';
    } else if (eventType === 'invoice.payment_failed') {
      targetStatus = 'past_due';
    } else if (eventType === 'customer.subscription.deleted') {
      targetStatus = 'canceled';
    } else if (eventType === 'customer.subscription.updated' && obj.status) {
      if (obj.status === 'active' || obj.status === 'trialing') targetStatus = 'active';
      else if (obj.status === 'past_due') targetStatus = 'past_due';
      else if (obj.status === 'unpaid') targetStatus = 'unpaid';
      else if (obj.status === 'canceled') targetStatus = 'canceled';
    }

    return {
      eventId: String(body.id || `stripe_${obj.id || Date.now()}`),
      provider: 'stripe',
      eventType,
      workspaceId: String(meta.workspace_id || meta.workspaceId || 'default'),
      planTier,
      targetStatus,
      externalCustomerId: obj.customer ? String(obj.customer) : undefined,
      externalSubscriptionId: obj.subscription ? String(obj.subscription) : obj.id ? String(obj.id) : undefined,
      periodDays: 30,
    };
  }

  // 3. Mercado Pago / Custom unified payload
  const eventType = String(body.type || body.action || body.event || 'payment.updated');
  const meta = body.metadata || body.data?.metadata || {};
  const statusRaw = String(body.status || body.data?.status || '').toLowerCase();
  const planTier = normalizePlanTier(
    body.plan_tier || body.planTier || meta.plan_tier || body.external_reference,
    typeof body.transaction_amount === 'number' ? body.transaction_amount : undefined
  );

  let targetStatus: SubscriptionStatus | null = null;
  if (
    eventType === 'PAYMENT_CONFIRMED' ||
    eventType === 'invoice.paid' ||
    eventType === 'payment.approved' ||
    statusRaw === 'approved' ||
    statusRaw === 'authorized' ||
    statusRaw === 'paid'
  ) {
    targetStatus = 'active';
  } else if (
    eventType === 'PAYMENT_OVERDUE' ||
    eventType === 'invoice.payment_failed' ||
    statusRaw === 'past_due' ||
    statusRaw === 'overdue'
  ) {
    targetStatus = 'past_due';
  } else if (
    eventType === 'SUBSCRIPTION_DELETED' ||
    eventType === 'customer.subscription.deleted' ||
    statusRaw === 'cancelled' ||
    statusRaw === 'canceled'
  ) {
    targetStatus = 'canceled';
  } else if (statusRaw === 'unpaid' || statusRaw === 'rejected') {
    targetStatus = 'unpaid';
  }

  return {
    eventId: String(body.id || body.eventId || `mp_${Date.now()}`),
    provider: body.provider || 'mercadopago',
    eventType,
    workspaceId: String(body.workspace_id || body.workspaceId || meta.workspace_id || 'default'),
    planTier,
    targetStatus,
    externalCustomerId: body.customer_id ? String(body.customer_id) : undefined,
    externalSubscriptionId: body.subscription_id ? String(body.subscription_id) : undefined,
    periodDays: Number(body.period_days || 30),
  };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  // Webhook endpoint MUST read raw body before express.json() for HMAC signature checks
  app.post(
    '/api/webhooks/payment',
    express.raw({ type: 'application/json', limit: '1mb' }),
    async (req: Request, res: Response) => {
      try {
        const rawBody = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(JSON.stringify(req.body ?? {}));

        const stripeSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
        const asaasToken = process.env.ASAAS_WEBHOOK_TOKEN || '';
        const mpSecret = process.env.MERCADOPAGO_WEBHOOK_SECRET || '';
        const genericSecret = process.env.PAYMENT_WEBHOOK_SECRET || '';

        const stripeSig = req.header('stripe-signature');
        const asaasSig = req.header('asaas-access-token');
        const mpSig = req.header('x-signature');
        const genericHeader = req.header('x-webhook-secret') || req.header('authorization')?.replace(/^Bearer\s+/i, '');

        const anySecretConfigured = Boolean(stripeSecret || asaasToken || mpSecret || genericSecret);
        let verified = false;

        if (stripeSig && stripeSecret) {
          verified = verifyStripeSignature(rawBody, stripeSig, stripeSecret);
        } else if (asaasSig && asaasToken) {
          verified = safeTimingEqual(asaasSig, asaasToken);
        } else if (mpSig && mpSecret) {
          verified = verifyMercadoPagoSignature(req, rawBody, mpSecret);
        } else if (genericHeader && genericSecret) {
          verified = safeTimingEqual(genericHeader, genericSecret);
        } else if (!anySecretConfigured && process.env.ALLOW_UNSIGNED_DEV_WEBHOOKS === 'true') {
          verified = true;
        }

        if (!verified) {
          return res.status(anySecretConfigured ? 401 : 503).json({
            ok: false,
            error: anySecretConfigured
              ? 'Assinatura/Token de webhook inválido.'
              : 'Configure STRIPE_WEBHOOK_SECRET, ASAAS_WEBHOOK_TOKEN, MERCADOPAGO_WEBHOOK_SECRET ou PAYMENT_WEBHOOK_SECRET no servidor.',
          });
        }

        const parsed = JSON.parse(rawBody.toString('utf8')) as Record<string, any>;
        const normalized = normalizeWebhookPayload(parsed);

        if (!normalized.targetStatus) {
          return res.status(200).json({
            ok: true,
            ignored: true,
            reason: `Evento ${normalized.eventType} não altera status de assinatura.`,
          });
        }

        const supabaseAdmin = getSupabaseAdmin();
        if (!supabaseAdmin) {
          return res.status(503).json({
            ok: false,
            error:
              'SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY devem estar configurados no ambiente do servidor.',
          });
        }

        const { data, error } = await supabaseAdmin.rpc('maisobra_apply_payment_webhook', {
          p_event_id: normalized.eventId,
          p_provider: normalized.provider,
          p_event_type: normalized.eventType,
          p_workspace_id: normalized.workspaceId,
          p_plan_tier: normalized.planTier,
          p_status: normalized.targetStatus,
          p_external_customer_id: normalized.externalCustomerId ?? null,
          p_external_subscription_id: normalized.externalSubscriptionId ?? null,
          p_period_days: normalized.periodDays,
          p_payload: parsed,
        });

        if (error) {
          console.error('[webhook] Supabase RPC error:', error.message);
          return res.status(500).json({ ok: false, error: error.message });
        }

        return res.status(200).json({
          ok: true,
          processed: data,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro interno no webhook.';
        console.error('[webhook] Processing failed:', message);
        return res.status(400).json({ ok: false, error: message });
      }
    }
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY);
    const hasAsaas = Boolean(process.env.ASAAS_API_KEY);
    const hasMercadoPago = Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN);
    res.json({
      ok: true,
      gateways: {
        stripe: hasStripe,
        asaas: hasAsaas,
        mercadopago: hasMercadoPago,
      },
      supabaseAdminConfigured: Boolean(
        (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL) &&
          process.env.SUPABASE_SERVICE_ROLE_KEY
      ),
    });
  });

  app.post('/api/billing/create-checkout', async (req: Request, res: Response) => {
    const { planTier, workspaceId = 'default', customerEmail = '', preferredProvider } = req.body ?? {};
    const isVisitorPremium =
      typeof planTier === 'string' && planTier.trim().toLowerCase() === 'visitante_premium';
    const validTier = isVisitorPremium ? null : normalizePlanTier(planTier);
    if (!isVisitorPremium && !validTier) {
      return res.status(400).json({ ok: false, error: 'Plano inválido selecionado.' });
    }

    const plan = isVisitorPremium ? VISITANTE_PREMIUM_SPEC : SERVER_PLAN_SPECS[validTier!];
    const appBaseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const stripeKey = process.env.STRIPE_SECRET_KEY || '';
    const asaasKey = process.env.ASAAS_API_KEY || '';
    const mpToken = process.env.MERCADOPAGO_ACCESS_TOKEN || '';

    // 1. Stripe Checkout Session if key is set
    if ((preferredProvider === 'stripe' || !preferredProvider) && stripeKey) {
      try {
        const form = new URLSearchParams();
        form.set('mode', 'subscription');
        form.set('success_url', `${appBaseUrl}/?checkout=success&plan=${plan.id}`);
        form.set('cancel_url', `${appBaseUrl}/?checkout=canceled&plan=${plan.id}`);
        if (customerEmail) form.set('customer_email', String(customerEmail));
        form.set('metadata[workspace_id]', String(workspaceId));
        form.set('metadata[plan_tier]', plan.id);
        form.set('line_items[0][quantity]', '1');
        form.set('line_items[0][price_data][currency]', 'brl');
        form.set('line_items[0][price_data][unit_amount]', String(plan.priceCents));
        form.set('line_items[0][price_data][recurring][interval]', 'month');
        form.set('line_items[0][price_data][product_data][name]', `MaisObra — ${plan.name}`);

        const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        });
        const stripeData = (await stripeRes.json()) as { url?: string; error?: { message?: string } };
        if (stripeRes.ok && stripeData.url) {
          return res.json({ ok: true, provider: 'stripe', checkoutUrl: stripeData.url, plan });
        }
        return res.status(502).json({
          ok: false,
          error: stripeData.error?.message || 'Erro ao gerar sessão no Stripe.',
        });
      } catch (err) {
        return res.status(502).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Falha de comunicação com o Stripe.',
        });
      }
    }

    // 2. Mercado Pago Preapproval / Checkout Preference if token is set
    if ((preferredProvider === 'mercadopago' || !preferredProvider) && mpToken) {
      try {
        const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${mpToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            items: [
              {
                title: `MaisObra — ${plan.name} (Mensal)`,
                quantity: 1,
                currency_id: 'BRL',
                unit_price: plan.priceMonthly,
              },
            ],
            payer: customerEmail ? { email: String(customerEmail) } : undefined,
            external_reference: `${workspaceId}:${plan.id}`,
            metadata: { workspace_id: String(workspaceId), plan_tier: plan.id },
            back_urls: {
              success: `${appBaseUrl}/?checkout=success&plan=${plan.id}`,
              failure: `${appBaseUrl}/?checkout=canceled&plan=${plan.id}`,
              pending: `${appBaseUrl}/?checkout=pending&plan=${plan.id}`,
            },
            notification_url: `${appBaseUrl}/api/webhooks/payment`,
          }),
        });
        const mpData = (await mpRes.json()) as { init_point?: string; message?: string };
        if (mpRes.ok && mpData.init_point) {
          return res.json({ ok: true, provider: 'mercadopago', checkoutUrl: mpData.init_point, plan });
        }
        return res.status(502).json({
          ok: false,
          error: mpData.message || 'Erro ao criar preferência no Mercado Pago.',
        });
      } catch (err) {
        return res.status(502).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Falha de comunicação com Mercado Pago.',
        });
      }
    }

    // 3. Asaas link status (requires customer ID or API key)
    if ((preferredProvider === 'asaas' || !preferredProvider) && asaasKey) {
      try {
        const asaasBase = process.env.ASAAS_API_BASE_URL || 'https://api.asaas.com/v3';
        const asaasRes = await fetch(`${asaasBase}/paymentLinks`, {
          method: 'POST',
          headers: {
            access_token: asaasKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: `MaisObra — ${plan.name}`,
            description: `${workspaceId}:${plan.id}`,
            value: plan.priceMonthly,
            billingType: 'UNDEFINED',
            chargeType: 'RECURRENT',
            subscriptionCycle: 'MONTHLY',
          }),
        });
        const asaasData = (await asaasRes.json()) as { url?: string; errors?: { description?: string }[] };
        if (asaasRes.ok && asaasData.url) {
          return res.json({ ok: true, provider: 'asaas', checkoutUrl: asaasData.url, plan });
        }
        return res.status(502).json({
          ok: false,
          error: asaasData.errors?.[0]?.description || 'Erro ao criar link recorrente no Asaas.',
        });
      } catch (err) {
        return res.status(502).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Falha de comunicação com o Asaas.',
        });
      }
    }

    return res.json({
      ok: true,
      mode: 'pending_gateway_keys',
      checkoutUrl: null,
      plan,
      message:
        'Nenhuma chave de gateway de pagamento configurada no servidor. Insira STRIPE_SECRET_KEY, ASAAS_API_KEY ou MERCADOPAGO_ACCESS_TOKEN no ambiente para gerar links de checkout automáticos.',
    });
  });

  // Frontend middleware (Vite in dev, static dist in production)
  const isProduction =
    process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start';
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[MaisObra Server] Running on http://0.0.0.0:${port}`);
  });
}

void startServer();
