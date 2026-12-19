// ============================================================================
// Supabase Edge Function Alternativa: payment-webhook
// Deploy: supabase functions deploy payment-webhook
// ============================================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type PlanTier = 'bronze' | 'prata' | 'ouro' | 'platinum';

function resolvePlanTier(raw: unknown, amount?: number): PlanTier | null {
  if (typeof raw === 'string') {
    const clean = raw.toLowerCase();
    if (clean.includes('platinum')) return 'platinum';
    if (clean.includes('ouro')) return 'ouro';
    if (clean.includes('prata')) return 'prata';
    if (clean.includes('bronze')) return 'bronze';
  }
  if (typeof amount === 'number') {
    if (Math.abs(amount - 999.99) < 1) return 'platinum';
    if (Math.abs(amount - 299.99) < 1) return 'ouro';
    if (Math.abs(amount - 149.9) < 1) return 'prata';
    if (Math.abs(amount - 89.9) < 1) return 'bronze';
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const webhookSecret =
    Deno.env.get('ASAAS_WEBHOOK_TOKEN') ||
    Deno.env.get('PAYMENT_WEBHOOK_SECRET') ||
    '';
  const providedToken =
    req.headers.get('asaas-access-token') ||
    req.headers.get('x-webhook-secret') ||
    '';

  if (!webhookSecret || providedToken !== webhookSecret) {
    return new Response(JSON.stringify({ ok: false, error: 'Unauthorized webhook' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const body = await req.json();
  const eventType = String(body.event || body.type || '');
  const payment = body.payment || body.data?.object || {};
  const amount = Number(payment.value ?? (payment.amount_paid ? payment.amount_paid / 100 : 0));
  const workspaceId = String(
    payment.metadata?.workspace_id ||
      String(payment.externalReference || '').split(':')[0] ||
      'default'
  );
  const planTier = resolvePlanTier(
    payment.metadata?.plan_tier || String(payment.externalReference || '').split(':')[1],
    amount
  );

  let status: 'active' | 'past_due' | 'canceled' | null = null;
  if (
    eventType === 'PAYMENT_CONFIRMED' ||
    eventType === 'PAYMENT_RECEIVED' ||
    eventType === 'invoice.paid'
  ) {
    status = 'active';
  } else if (eventType === 'PAYMENT_OVERDUE' || eventType === 'invoice.payment_failed') {
    status = 'past_due';
  } else if (
    eventType === 'SUBSCRIPTION_DELETED' ||
    eventType === 'customer.subscription.deleted'
  ) {
    status = 'canceled';
  }

  if (!status) {
    return new Response(JSON.stringify({ ok: true, ignored: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  const { data, error } = await supabase.rpc('maisobra_apply_payment_webhook', {
    p_event_id: String(body.id || `${eventType}_${Date.now()}`),
    p_provider: body.type ? 'stripe' : 'asaas',
    p_event_type: eventType,
    p_workspace_id: workspaceId,
    p_plan_tier: planTier,
    p_status: status,
    p_external_customer_id: payment.customer ? String(payment.customer) : null,
    p_external_subscription_id: payment.subscription ? String(payment.subscription) : null,
    p_period_days: 30,
    p_payload: body,
  });

  if (error) {
    return new Response(JSON.stringify({ ok: false, error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ ok: true, data }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
