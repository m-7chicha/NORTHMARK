/**
 * Module & edition registry. Core modules are industry-neutral; editions are versioned
 * configuration packs (terminology, KPIs, field mappings, analysis templates, role presets,
 * AI defaults). New industries add an edition entry — never a fork of core code.
 */

export const AI_LEVELS = ['read', 'analyze', 'research', 'prepare', 'write', 'execute', 'administer'] as const;
export type AiLevel = (typeof AI_LEVELS)[number];

export interface ModuleDef {
  id: string;
  name: string;
  nav: 'growth' | 'intelligence' | 'data' | 'team' | 'admin';
  dependsOn: string[];
  permissions: string[];          // human permission actions available on this module
  aiLevels: AiLevel[];            // AI capability levels meaningful for this module
  sensitive?: boolean;            // stricter access (finance/HR/legal)
  core?: boolean;                 // cannot be disabled
}

export const MODULES: ModuleDef[] = [
  { id: 'overview', name: 'Growth Overview', nav: 'growth', dependsOn: [], permissions: ['read'], aiLevels: ['read'], core: true },
  { id: 'profile', name: 'Business Profile', nav: 'growth', dependsOn: [], permissions: ['read', 'write'], aiLevels: ['read', 'analyze', 'prepare', 'write'], core: true },
  { id: 'data', name: 'Business Data', nav: 'data', dependsOn: [], permissions: ['read', 'write', 'delete'], aiLevels: ['read', 'analyze', 'prepare', 'write'], core: true },
  { id: 'intake', name: 'Universal AI Intake', nav: 'data', dependsOn: ['data'], permissions: ['read', 'write', 'review'], aiLevels: ['read', 'analyze', 'prepare', 'write'], core: true },
  { id: 'finance', name: 'Business Intelligence', nav: 'intelligence', dependsOn: ['data'], permissions: ['read'], aiLevels: ['read', 'analyze', 'prepare'], sensitive: true },
  { id: 'customers', name: 'Customer Intelligence', nav: 'intelligence', dependsOn: ['data'], permissions: ['read'], aiLevels: ['read', 'analyze', 'prepare', 'write'] },
  { id: 'products', name: 'Product & Revenue Intelligence', nav: 'intelligence', dependsOn: ['data'], permissions: ['read'], aiLevels: ['read', 'analyze', 'prepare', 'write'] },
  { id: 'market', name: 'Market Intelligence', nav: 'intelligence', dependsOn: [], permissions: ['read', 'write'], aiLevels: ['read', 'analyze', 'research', 'prepare'] },
  { id: 'opportunities', name: 'Opportunities', nav: 'growth', dependsOn: ['data'], permissions: ['read', 'write'], aiLevels: ['read', 'analyze', 'prepare', 'write'] },
  { id: 'strategies', name: 'Growth Strategies', nav: 'growth', dependsOn: ['opportunities'], permissions: ['read', 'write', 'approve'], aiLevels: ['read', 'analyze', 'prepare', 'write'] },
  { id: 'execution', name: 'Execution Center', nav: 'growth', dependsOn: ['strategies'], permissions: ['read', 'prepare', 'approve', 'execute'], aiLevels: ['read', 'prepare', 'execute'] },
  { id: 'performance', name: 'Performance & Growth Evidence', nav: 'growth', dependsOn: ['strategies'], permissions: ['read', 'write'], aiLevels: ['read', 'analyze'] },
  { id: 'integrations', name: 'Connected Platforms', nav: 'data', dependsOn: ['data'], permissions: ['read', 'manage'], aiLevels: ['read', 'administer'] },
  { id: 'team', name: 'Team & Permissions', nav: 'team', dependsOn: [], permissions: ['read', 'write', 'read_sensitive'], aiLevels: ['read', 'analyze'], sensitive: true, core: true },
  { id: 'tasks', name: 'Tasks & Accountability', nav: 'team', dependsOn: ['team'], permissions: ['read', 'write', 'manage'], aiLevels: ['read', 'analyze', 'prepare', 'write'] },
  { id: 'notifications', name: 'Notifications', nav: 'team', dependsOn: [], permissions: ['read'], aiLevels: [], core: true },
  { id: 'admin', name: 'Company Administration', nav: 'admin', dependsOn: [], permissions: ['read', 'manage', 'audit', 'billing'], aiLevels: ['administer'], core: true },
  { id: 'ai', name: 'AI Controls', nav: 'admin', dependsOn: [], permissions: ['read', 'run', 'manage'], aiLevels: [], core: true },
];
export const moduleById = (id: string) => MODULES.find((m) => m.id === id);

/** Every human permission string `module:action`. Owner gets '*'. */
export const ALL_PERMISSIONS = MODULES.flatMap((m) => m.permissions.map((p) => `${m.id}:${p}`));

export interface KpiDef { key: string; version: number; name: string; unit: 'currency' | 'count' | 'ratio' | 'percent'; direction: 'up' | 'down' }

export const CORE_KPIS: KpiDef[] = [
  { key: 'revenue', version: 1, name: 'Revenue', unit: 'currency', direction: 'up' },
  { key: 'transactions', version: 1, name: 'Transactions', unit: 'count', direction: 'up' },
  { key: 'avg_order_value', version: 1, name: 'Average transaction value', unit: 'currency', direction: 'up' },
  { key: 'active_customers', version: 1, name: 'Active customers', unit: 'count', direction: 'up' },
  { key: 'repeat_rate', version: 1, name: 'Repeat customer rate', unit: 'percent', direction: 'up' },
  { key: 'gross_margin_pct', version: 1, name: 'Gross margin', unit: 'percent', direction: 'up' },
  { key: 'expenses', version: 1, name: 'Expenses', unit: 'currency', direction: 'down' },
];

export interface OpportunityTemplateUse { key: string; params?: Record<string, number | string> }

export interface EditionDef {
  id: string;
  version: string;
  name: string;
  industry: string;
  businessModels: string[];
  modules: string[];                       // enabled by default
  terminology: Record<string, string>;     // UI label overrides, e.g. customer -> client
  kpis: string[];                          // keys from CORE_KPIS shown on overview
  fieldSynonyms: Record<string, string[]>; // extra header synonyms for canonical mapping
  opportunityTemplates: OpportunityTemplateUse[];
  integrations: string[];
  rolePresets: Record<string, string[]>;
  aiDefaults: { specialist: string; module: string; levels: AiLevel[] }[];
  onboardingChecklist: string[];
}

const BASE_ROLES: Record<string, string[]> = {
  owner: ['*'],
  admin: ALL_PERMISSIONS.filter((p) => p !== 'admin:billing'),
  manager: ['overview:read', 'profile:read', 'data:read', 'intake:read', 'intake:write', 'intake:review', 'finance:read', 'customers:read',
    'products:read', 'market:read', 'opportunities:read', 'opportunities:write', 'strategies:read', 'strategies:write',
    'execution:read', 'execution:prepare', 'performance:read', 'integrations:read', 'team:read', 'tasks:read', 'tasks:write',
    'tasks:manage', 'notifications:read', 'ai:read', 'ai:run'],
  analyst: ['overview:read', 'profile:read', 'data:read', 'intake:read', 'intake:write', 'customers:read', 'products:read',
    'market:read', 'market:write', 'opportunities:read', 'opportunities:write', 'strategies:read', 'performance:read',
    'notifications:read', 'tasks:read', 'ai:read', 'ai:run'],
  employee: ['overview:read', 'intake:read', 'intake:write', 'tasks:read', 'notifications:read'],
};

// Conservative AI defaults: read/analyze/prepare only. No write, execute or administer by default.
const BASE_AI_DEFAULTS: EditionDef['aiDefaults'] = [
  { specialist: 'file_analyst', module: 'intake', levels: ['read', 'analyze', 'prepare'] },
  { specialist: 'data_analyst', module: 'data', levels: ['read', 'analyze'] },
  { specialist: 'finance_analyst', module: 'finance', levels: ['read', 'analyze'] },
  { specialist: 'customer_analyst', module: 'customers', levels: ['read', 'analyze'] },
  { specialist: 'product_analyst', module: 'products', levels: ['read', 'analyze'] },
  { specialist: 'opportunity_analyst', module: 'opportunities', levels: ['read', 'analyze', 'prepare'] },
  { specialist: 'opportunity_analyst', module: 'customers', levels: ['read', 'analyze'] },
  { specialist: 'opportunity_analyst', module: 'products', levels: ['read', 'analyze'] },
  { specialist: 'opportunity_analyst', module: 'finance', levels: ['read', 'analyze'] },
  { specialist: 'strategy_architect', module: 'strategies', levels: ['read', 'prepare'] },
  { specialist: 'strategy_architect', module: 'opportunities', levels: ['read'] },
  { specialist: 'performance_evaluator', module: 'performance', levels: ['read', 'analyze'] },
  { specialist: 'team_coordinator', module: 'tasks', levels: ['read', 'analyze', 'prepare'] },
];

const ALL_MODULE_IDS = MODULES.map((m) => m.id);

export const EDITIONS: EditionDef[] = [
  {
    id: 'universal-starter', version: '1.0.0', name: 'Universal SME Starter', industry: 'general',
    businessModels: ['b2c', 'b2b', 'services', 'products'],
    modules: ALL_MODULE_IDS,
    terminology: {},
    kpis: ['revenue', 'transactions', 'avg_order_value', 'active_customers', 'repeat_rate', 'gross_margin_pct'],
    fieldSynonyms: {},
    opportunityTemplates: [
      { key: 'reactivate_inactive_customers', params: { inactivity_days: 120 } },
      { key: 'bundle_frequent_pairs', params: { min_support: 3 } },
      { key: 'improve_low_margin_items', params: { margin_threshold: 0.2 } },
      { key: 'grow_repeat_purchases' },
      { key: 'reduce_top_expense_category' },
      { key: 'customer_concentration_risk', params: { share_threshold: 0.3 } },
    ],
    integrations: ['csv_excel', 'shopify'],
    rolePresets: BASE_ROLES,
    aiDefaults: BASE_AI_DEFAULTS,
    onboardingChecklist: ['sales_data', 'product_list', 'customer_list', 'expenses', 'business_profile'],
  },
  {
    id: 'retail', version: '1.0.0', name: 'Retail / Shops', industry: 'retail',
    businessModels: ['b2c', 'products', 'multi_branch'],
    modules: ALL_MODULE_IDS,
    terminology: { transaction: 'sale', product: 'item' },
    kpis: ['revenue', 'transactions', 'avg_order_value', 'gross_margin_pct', 'repeat_rate'],
    fieldSynonyms: { 'transaction.external_ref': ['receipt', 'receipt no', 'ticket', 'ticket no'], 'line.quantity': ['units', 'pcs'], 'transaction.branch': ['store', 'shop', 'outlet'] },
    opportunityTemplates: [
      { key: 'bundle_frequent_pairs', params: { min_support: 5 } },
      { key: 'improve_low_margin_items', params: { margin_threshold: 0.25 } },
      { key: 'reactivate_inactive_customers', params: { inactivity_days: 60 } },
      { key: 'reduce_top_expense_category' },
    ],
    integrations: ['csv_excel', 'shopify'],
    rolePresets: BASE_ROLES,
    aiDefaults: BASE_AI_DEFAULTS,
    onboardingChecklist: ['sales_data', 'product_list', 'stock_levels', 'expenses', 'branches'],
  },
  {
    id: 'services', version: '1.0.0', name: 'Services / Agencies', industry: 'services',
    businessModels: ['b2b', 'services', 'retainers'],
    modules: ALL_MODULE_IDS,
    terminology: { customer: 'client', product: 'service', transaction: 'invoice' },
    kpis: ['revenue', 'active_customers', 'avg_order_value', 'repeat_rate', 'expenses'],
    fieldSynonyms: { 'transaction.external_ref': ['invoice', 'invoice no', 'invoice number'], 'customer.name': ['client', 'client name', 'account'], 'line.quantity': ['hours', 'days'] },
    opportunityTemplates: [
      { key: 'customer_concentration_risk', params: { share_threshold: 0.25 } },
      { key: 'reactivate_inactive_customers', params: { inactivity_days: 180 } },
      { key: 'grow_repeat_purchases' },
      { key: 'reduce_top_expense_category' },
    ],
    integrations: ['csv_excel'],
    rolePresets: BASE_ROLES,
    aiDefaults: BASE_AI_DEFAULTS,
    onboardingChecklist: ['invoices', 'client_list', 'service_catalog', 'expenses', 'business_profile'],
  },
];

export function getEdition(id: string): EditionDef {
  const e = EDITIONS.find((x) => x.id === id);
  if (!e) throw new Error(`Unknown edition ${id}`);
  return e;
}

/** Default accountability & approval policy; stored per tenant in tenants.settings and editable. */
export const DEFAULT_TENANT_SETTINGS = {
  accountability: { periodDays: 30, orangeAt: 3, redAt: 5, graceHours: 24 },
  approvals: { internalWriteRequiresApproval: false, preApprovals: [] as { kind: string; maxRisk: number }[] },
  ai: { fullAccess: null as null | { enabledBy: string; acknowledgedAt: string } },
  retention: { deletedFileRetentionDays: 30 },
};
