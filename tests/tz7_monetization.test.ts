import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();

function loadModule(relPath: string, extraCtx: Record<string, any> = {}) {
  const code = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const ctx: Record<string, any> = {
    console,
    Date,
    Math,
    JSON,
    Number,
    String,
    Array,
    Object,
    module: { exports: {} },
    ...extraCtx
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: relPath });
  return ctx;
}

test('TZ-7 M1: IqraEntitlements exposes verbatim calm copy, 4 tiers, 6 tools, 10 FAQs, zero pressure', () => {
  const ctx = loadModule('js/core/entitlements.js');
  const ent = ctx.IqraEntitlements;
  assert.ok(ent, 'IqraEntitlements must exist');
  assert.equal(ent.isSalesOpen(), false, 'Sales must remain closed in M1');
  assert.equal(ent.PLAN_TIERS.length, 4, '4 planned tiers expected');
  assert.deepEqual(
    JSON.parse(JSON.stringify(ent.PLAN_TIERS.map((t: any) => [t.id, t.priceRub, t.autoRenewDefault]))),
    [
      ['month', 199, false],
      ['year', 1490, false],
      ['family', 2490, false],
      ['lifetime', 3990, false]
    ]
  );
  assert.equal(ent.TOOL_ITEMS.length, 6, '6 tools expected in showcase');
  assert.equal(ent.FAQ_ITEMS.length, 10, '10 FAQ items expected per §6.4');
  assert.ok(ent.COPY.grantOffer.includes('3 месяца без вопросов'));
  assert.ok(ent.COPY.subtitle.includes('бесплатными навсегда'));

  // Verify zero forbidden pressure wording across COPY, PLAN_TIERS, TOOL_ITEMS, FAQ_ITEMS
  const allText = JSON.stringify({
    copy: ent.COPY,
    tiers: ent.PLAN_TIERS,
    tools: ent.TOOL_ITEMS,
    faqs: ent.FAQ_ITEMS
  });
  assert.equal(ent.hasForbiddenCopy(allText), null, 'Showcase text must contain zero forbidden pressure words');
  assert.equal(ent.hasForbiddenCopy('Последний шанс купить сегодня!'), 'последний шанс');
});

test('TZ-7 M1: token parser validates structure and <=14d TTL, never locks data on expiry', () => {
  const ctx = loadModule('js/core/entitlements.js');
  const ent = ctx.IqraEntitlements;
  const now = 1_765_900_000;

  assert.equal(ent.parseEntitlementTokenShape(null, now).valid, false);
  assert.equal(ent.parseEntitlementTokenShape({ sub: 'u1' }, now).reason, 'malformed');

  const overTtl = ent.parseEntitlementTokenShape({
    sub: 'u1',
    plan: 'year',
    features: ['hifz'],
    iat: now,
    exp: now + 30 * 86400,
    jti: 'j1',
    sig: 'ed25519-sig'
  }, now);
  assert.equal(overTtl.valid, false);
  assert.equal(overTtl.reason, 'ttl_exceeded');

  const validTok = {
    sub: 'u1',
    plan: 'year',
    features: ['hifz', 'diary'],
    iat: now - 3600,
    exp: now + 7 * 86400,
    jti: 'j2',
    sig: 'ed25519-sig'
  };
  const ok = ent.parseEntitlementTokenShape(validTok, now);
  assert.equal(ok.valid, true);
  assert.equal(ok.offlineValid, true);
  assert.equal(ent.getPlanSummary(validTok).dataLocked, false);

  const expiredTok = { ...validTok, exp: now - 10 };
  const expRes = ent.parseEntitlementTokenShape(expiredTok, now);
  assert.equal(expRes.valid, false);
  assert.equal(expRes.expired, true);
  assert.equal(ent.canExportOrReadUserData(), true, 'User data export/read must always stay unlocked');
});

test('TZ-7 M1: settings.js & actions.js wire openIqraPlusModal + openTermsDraftModal without prechecked autorenew or paywall', () => {
  const settingsSrc = fs.readFileSync(path.join(ROOT, 'js/components/settings.js'), 'utf8');
  const actionsSrc = fs.readFileSync(path.join(ROOT, 'js/actions.js'), 'utf8');

  assert.ok(actionsSrc.includes("'openIqraPlusModal'"));
  assert.ok(actionsSrc.includes("'openTermsDraftModal'"));
  assert.ok(settingsSrc.includes('function openIqraPlusModal()'));
  assert.ok(settingsSrc.includes('function openTermsDraftModal()'));
  assert.ok(settingsSrc.includes('settings-iqra-plus-btn'));
  assert.ok(settingsSrc.includes('settings-terms-btn'));
  assert.ok(settingsSrc.includes('type="checkbox" disabled aria-disabled="true"'), 'Auto-renew preview checkbox must never be pre-checked');
  assert.ok(!settingsSrc.includes('checked><span>Продлевать автоматически'), 'Auto-renew must never be pre-selected');
});
