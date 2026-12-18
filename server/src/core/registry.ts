/**
 * Module & workspace registry. One platform, one intelligence engine; each business profile
 * (Physical Shop, E-commerce, General SME) is a configuration pack: enabled modules, navigation,
 * terminology, KPIs, AI specialists, risk categories, intake guidance and role presets.
 * New industries add an edition entry — never a fork of core code.
 */

export const AI_LEVELS = ['read', 'analyze', 'research', 'prepare', 'write', 'execute', 'administer'] as const;
export type AiLevel = (typeof AI_LEVELS)[number];

export interface ModuleDef {
  id: string;
  name: string;
  nav: 'growth' | 'intelligence' | 'data' | 'team' | 'admin' | 'operations';
  dependsOn: string[];
  permissions: string[];          // human permission actions available on this module
  aiLevels: AiLevel[];            // AI capability levels meaningful for this module
  sensitive?: boolean;            // stricter access (finance/HR/legal)
  core?: boolean;                 // cannot be disabled
}

export const MODULES: ModuleDef[] = [
  { id: 'overview', name: 'Overview', nav: 'growth', dependsOn: [], permissions: ['read'], aiLevels: ['read'], core: true },
  { id: 'profile', name: 'Business Profile', nav: 'growth', dependsOn: [], permissions: ['read', 'write'], aiLevels: ['read', 'analyze', 'prepare', 'write'], core: true },
  { id: 'data', name: 'Business Data', nav: 'data', dependsOn: [], permissions: ['read', 'write', 'delete'], aiLevels: ['read', 'analyze', 'prepare', 'write'], core: true },
  { id: 'intake', name: 'Universal AI Intake', nav: 'data', dependsOn: ['data'], permissions: ['read', 'write', 'review'], aiLevels: ['read', 'analyze', 'prepare', 'write'], core: true },
  // operational modules (enabled per business profile)
  { id: 'sales', name: 'Sales', nav: 'operations', dependsOn: ['data'], permissions: ['read', 'write'], aiLevels: ['read', 'analyze'] },
  { id: 'stock', name: 'Products & Stock', nav: 'operations', dependsOn: ['data'], permissions: ['read', 'write', 'review'], aiLevels: ['read', 'analyze', 'prepare'] },
  { id: 'suppliers', name: 'Suppliers & Purchases', nav: 'operations', dependsOn: ['data'], permissions: ['read', 'write', 'pay'], aiLevels: ['read', 'analyze', 'prepare'] },
  { id: 'expenses', name: 'Expenses & Cash', nav: 'operations', dependsOn: ['data'], permissions: ['read', 'write'], aiLevels: ['read', 'analyze'], sensitive: true },
  { id: 'orders', name: 'Orders', nav: 'operations', dependsOn: ['data'], permissions: ['read', 'write'], aiLevels: ['read', 'analyze', 'prepare'] },
  { id: 'delivery', name: 'Delivery & Logistics', nav: 'operations', dependsOn: ['orders'], permissions: ['read', 'write', 'reconcile'], aiLevels: ['read', 'analyze', 'prepare'] },
  { id: 'marketing', name: 'Marketing Intelligence', nav: 'operations', dependsOn: ['data'], permissions: ['read', 'write', 'approve'], aiLevels: ['read', 'analyze', 'research', 'prepare'] },
  { id: 'crm', name: 'CRM & Clients', nav: 'operations', dependsOn: ['data'], permissions: ['read', 'write'], aiLevels: ['read', 'analyze', 'prepare'] },
  { id: 'projects', name: 'Projects & Operations', nav: 'operations', dependsOn: ['data'], permissions: ['read', 'write'], aiLevels: ['read', 'analyze', 'prepare'] },
  { id: 'invoicing', name: 'Finance & Invoicing', nav: 'operations', dependsOn: ['data'], permissions: ['read', 'write'], aiLevels: ['read', 'analyze'], sensitive: true },
  // intelligence & growth
  { id: 'finance', name: 'Business Intelligence', nav: 'intelligence', dependsOn: ['data'], permissions: ['read'], aiLevels: ['read', 'analyze', 'prepare'], sensitive: true },
  { id: 'customers', name: 'Customers', nav: 'intelligence', dependsOn: ['data'], permissions: ['read', 'write'], aiLevels: ['read', 'analyze', 'prepare', 'write'] },
  { id: 'products', name: 'Product & Revenue Intelligence', nav: 'intelligence', dependsOn: ['data'], permissions: ['read'], aiLevels: ['read', 'analyze', 'prepare', 'write'] },
  { id: 'market', name: 'Market Intelligence', nav: 'intelligence', dependsOn: [], permissions: ['read', 'write'], aiLevels: ['read', 'analyze', 'research', 'prepare'] },
  { id: 'risk', name: 'Risk Center', nav: 'intelligence', dependsOn: [], permissions: ['read', 'write', 'manage'], aiLevels: ['read', 'analyze', 'prepare'], core: true },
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
export type Profile = 'shop' | 'ecommerce' | 'sme';

/** A navigation entry is a key the web app maps to a route and icon; grouping and order are configuration. */
export interface NavGroup { group: string; items: string[] }

export interface RiskCategoryDef { key: string; name: string }

export interface EditionDef {
  id: string;
  version: string;
  name: string;
  profile: Profile;
  selectable: boolean;                     // offered at sign-up
  industry: string;
  description: string;
  businessModels: string[];
  modules: string[];                       // enabled by default
  nav: NavGroup[];
  home: string;                            // landing route
  terminology: Record<string, string>;
  kpis: string[];
  fieldSynonyms: Record<string, string[]>;
  opportunityTemplates: OpportunityTemplateUse[];
  integrations: string[];
  rolePresets: Record<string, string[]>;
  aiDefaults: { specialist: string; module: string; levels: AiLevel[] }[];
  specialists: string[];                   // specialists active for this profile
  riskCategories: RiskCategoryDef[];
  intakeGuidance: { spreadsheets: string; pdf: string; images: string; manual: 'primary' | 'secondary' | 'supported' };
  assistantExamples: string[];
  onboardingChecklist: string[];
}

const perms = (mods: string[], actions?: Record<string, string[]>) =>
  mods.flatMap((m) => (actions?.[m] ?? moduleById(m)!.permissions).map((a) => `${m}:${a}`));

const READ_CORE = ['overview:read', 'profile:read', 'notifications:read', 'intake:read', 'intake:write', 'tasks:read', 'risk:read', 'ai:read'];

const BASE_ROLES: Record<string, string[]> = {
  owner: ['*'],
  admin: ALL_PERMISSIONS.filter((p) => p !== 'admin:billing'),
  manager: [...READ_CORE, 'data:read', 'intake:review', 'finance:read', 'customers:read', 'customers:write', 'products:read', 'market:read',
    'opportunities:read', 'opportunities:write', 'strategies:read', 'strategies:write', 'execution:read', 'execution:prepare', 'performance:read',
    'integrations:read', 'team:read', 'tasks:write', 'tasks:manage', 'ai:run', 'risk:write',
    ...perms(['sales', 'stock', 'suppliers', 'orders', 'delivery', 'marketing', 'crm', 'projects'], { suppliers: ['read', 'write'], delivery: ['read', 'write'], marketing: ['read', 'write'] }),
    'expenses:read', 'invoicing:read'],
  analyst: [...READ_CORE, 'data:read', 'customers:read', 'products:read', 'market:read', 'market:write', 'opportunities:read', 'opportunities:write',
    'strategies:read', 'performance:read', 'ai:run', 'sales:read', 'stock:read', 'orders:read', 'delivery:read', 'marketing:read', 'crm:read', 'projects:read'],
  finance_manager: [...READ_CORE, 'data:read', 'intake:review', 'finance:read', 'expenses:read', 'expenses:write', 'invoicing:read', 'invoicing:write',
    'suppliers:read', 'suppliers:pay', 'customers:read', 'crm:read', 'projects:read', 'performance:read', 'opportunities:read', 'strategies:read',
    'risk:write', 'tasks:write', 'team:read', 'ai:run'],
  sales_manager: [...READ_CORE, 'crm:read', 'crm:write', 'customers:read', 'customers:write', 'products:read', 'market:read', 'market:write',
    'opportunities:read', 'opportunities:write', 'strategies:read', 'invoicing:read', 'tasks:write', 'tasks:manage', 'team:read', 'ai:run'],
  operations_manager: [...READ_CORE, 'projects:read', 'projects:write', 'suppliers:read', 'suppliers:write', 'crm:read', 'customers:read',
    'opportunities:read', 'strategies:read', 'tasks:write', 'tasks:manage', 'team:read', 'risk:write', 'ai:run'],
  employee: ['overview:read', 'intake:read', 'intake:write', 'tasks:read', 'notifications:read'],
};

// Conservative AI defaults: read/analyze/prepare only. No write, execute or administer by default.
const grant = (specialist: string, modules: string[], levels: AiLevel[] = ['read', 'analyze']) => modules.map((module) => ({ specialist, module, levels }));
const BASE_AI_DEFAULTS: EditionDef['aiDefaults'] = [
  { specialist: 'file_analyst', module: 'intake', levels: ['read', 'analyze', 'prepare'] },
  { specialist: 'data_analyst', module: 'data', levels: ['read', 'analyze'] },
  ...grant('finance_analyst', ['finance', 'expenses', 'invoicing', 'sales', 'orders', 'delivery', 'marketing', 'suppliers', 'stock', 'projects']),
  ...grant('customer_analyst', ['customers', 'crm', 'orders']),
  ...grant('product_analyst', ['products', 'stock', 'sales', 'orders', 'suppliers']),
  ...grant('marketing_analyst', ['marketing', 'orders', 'delivery', 'products']),
  ...grant('operations_analyst', ['delivery', 'orders', 'projects', 'tasks', 'stock']),
  ...grant('supplier_analyst', ['suppliers', 'stock', 'products', 'projects']),
  ...grant('risk_analyst', ['risk', 'finance', 'expenses', 'stock', 'sales', 'orders', 'delivery', 'marketing', 'suppliers', 'customers', 'crm', 'projects', 'invoicing', 'tasks', 'integrations']),
  { specialist: 'risk_analyst', module: 'risk', levels: ['read', 'analyze', 'prepare'] },
  { specialist: 'content_studio', module: 'marketing', levels: ['read', 'prepare'] },
  { specialist: 'content_studio', module: 'products', levels: ['read'] },
  { specialist: 'opportunity_analyst', module: 'opportunities', levels: ['read', 'analyze', 'prepare'] },
  ...grant('opportunity_analyst', ['customers', 'products', 'finance', 'stock', 'orders', 'marketing', 'crm', 'projects', 'invoicing']),
  { specialist: 'strategy_architect', module: 'strategies', levels: ['read', 'prepare'] },
  ...grant('strategy_architect', ['opportunities', 'risk', 'finance', 'marketing', 'orders', 'delivery', 'projects', 'stock', 'invoicing', 'expenses', 'tasks', 'suppliers'], ['read']),
  { specialist: 'performance_evaluator', module: 'performance', levels: ['read', 'analyze'] },
  { specialist: 'team_coordinator', module: 'tasks', levels: ['read', 'analyze', 'prepare'] },
  { specialist: 'team_coordinator', module: 'team', levels: ['read', 'analyze'] },
];

const SHARED_TAIL = ['opportunities', 'strategies', 'execution', 'performance', 'risk', 'integrations', 'team', 'tasks', 'notifications', 'admin', 'ai', 'overview', 'profile', 'data', 'intake', 'market', 'finance', 'customers', 'products'];

export const RISK_CATEGORIES: Record<Profile, RiskCategoryDef[]> = {
  shop: [
    { key: 'cash_flow', name: 'Financial & cash flow' }, { key: 'inventory', name: 'Inventory & stock' }, { key: 'sales_demand', name: 'Sales & demand' },
    { key: 'supplier', name: 'Supplier' }, { key: 'loss_discrepancy', name: 'Loss & stock discrepancy' }, { key: 'product_quality', name: 'Product quality & expiry' },
    { key: 'customer_reputation', name: 'Customer & reputation' }, { key: 'operational', name: 'Operational continuity' },
  ],
  ecommerce: [
    { key: 'profitability', name: 'Financial & profitability' }, { key: 'orders', name: 'Order management' }, { key: 'inventory', name: 'Inventory & stock' },
    { key: 'delivery', name: 'Delivery & logistics' }, { key: 'cod_payment', name: 'Cash on delivery & payments' }, { key: 'marketing', name: 'Marketing & advertising' },
    { key: 'customer_reputation', name: 'Customer & reputation' }, { key: 'supplier', name: 'Supplier & procurement' }, { key: 'fraud_review', name: 'Transaction anomalies (review)' },
    { key: 'cybersecurity', name: 'Digital & cybersecurity' }, { key: 'integration', name: 'Platforms & integrations' }, { key: 'legal_privacy', name: 'Legal, regulatory & privacy' },
  ],
  sme: [
    { key: 'financial', name: 'Financial' }, { key: 'operational', name: 'Operational' }, { key: 'commercial', name: 'Commercial & market' },
    { key: 'supplier', name: 'Supplier & procurement' }, { key: 'strategic', name: 'Strategic' }, { key: 'hr', name: 'Human resources' },
    { key: 'legal', name: 'Legal & regulatory' }, { key: 'cybersecurity', name: 'Digital & cybersecurity' },
  ],
};

const SHOP: Omit<EditionDef, 'id' | 'version' | 'selectable' | 'name'> = {
  profile: 'shop', industry: 'retail',
  description: 'Traditional shop: simple daily sales, stock, purchases and expenses — manual first.',
  businessModels: ['b2c', 'products'],
  modules: [...SHARED_TAIL, 'sales', 'stock', 'suppliers', 'expenses'],
  home: '/',
  nav: [
    { group: 'My shop', items: ['overview', 'sales', 'stock', 'customers', 'suppliers', 'expenses'] },
    { group: 'Help & growth', items: ['assistant', 'opportunities', 'strategies', 'risk', 'market'] },
    { group: 'Team & settings', items: ['tasks', 'data', 'approvals', 'integrations', 'performance', 'notifications', 'profile', 'admin'] },
  ],
  terminology: { transaction: 'sale', product: 'product', customer: 'customer' },
  kpis: ['revenue', 'transactions', 'avg_order_value', 'gross_margin_pct', 'expenses'],
  fieldSynonyms: { 'transaction.external_ref': ['receipt', 'receipt no', 'ticket', 'ticket no', 'reçu', 'bon'], 'line.quantity': ['units', 'pcs', 'qté', 'quantité'], 'transaction.branch': ['store', 'shop', 'outlet', 'magasin'] },
  opportunityTemplates: [
    { key: 'bundle_frequent_pairs', params: { min_support: 5 } },
    { key: 'improve_low_margin_items', params: { margin_threshold: 0.15 } },
    { key: 'replenish_fast_movers' },
    { key: 'clear_slow_movers', params: { idle_days: 45 } },
    { key: 'reactivate_inactive_customers', params: { inactivity_days: 45 } },
    { key: 'reduce_top_expense_category' },
  ],
  integrations: ['csv_excel', 'square'],
  rolePresets: BASE_ROLES,
  aiDefaults: BASE_AI_DEFAULTS,
  specialists: ['finance_analyst', 'product_analyst', 'customer_analyst', 'supplier_analyst', 'operations_analyst', 'market_researcher', 'strategy_architect', 'risk_analyst'],
  riskCategories: RISK_CATEGORIES.shop,
  intakeGuidance: { spreadsheets: 'Sales, stock, product lists, expenses', pdf: 'Receipts, invoices, supplier documents', images: 'Photos of receipts, invoices and stock counts', manual: 'primary' },
  assistantExamples: ['Which products should I reorder this week?', 'Which products sell best?', 'Which products have weak margins?', 'Why did sales go down?', 'What should I improve this week?'],
  onboardingChecklist: ['product_list', 'first_sales', 'stock_levels', 'expenses', 'suppliers'],
};

const ECOM: Omit<EditionDef, 'id' | 'version' | 'selectable' | 'name'> = {
  profile: 'ecommerce', industry: 'ecommerce',
  description: 'Online business: orders, delivery and COD, marketing and real profitability.',
  businessModels: ['b2c', 'products', 'online'],
  modules: [...SHARED_TAIL, 'orders', 'delivery', 'marketing', 'stock', 'suppliers', 'expenses'],
  home: '/',
  nav: [
    { group: 'Operations', items: ['overview', 'orders', 'stock', 'customers', 'suppliers', 'delivery'] },
    { group: 'Money & marketing', items: ['profitability', 'marketing', 'assistant'] },
    { group: 'Growth & risk', items: ['opportunities', 'strategies', 'risk', 'market', 'performance'] },
    { group: 'Management', items: ['tasks', 'approvals', 'integrations', 'data', 'notifications', 'profile', 'admin'] },
  ],
  terminology: { transaction: 'order', product: 'product', customer: 'customer' },
  kpis: ['revenue', 'transactions', 'avg_order_value', 'repeat_rate', 'gross_margin_pct'],
  fieldSynonyms: { 'transaction.external_ref': ['order', 'order id', 'order number', 'commande', 'n° commande'], 'customer.phone': ['tel', 'téléphone', 'mobile'] },
  opportunityTemplates: [
    { key: 'improve_order_confirmation' }, { key: 'reduce_delivery_failures' }, { key: 'improve_campaign_profitability' },
    { key: 'reduce_cod_delays' }, { key: 'diversify_channels', params: { share_threshold: 0.6 } },
    { key: 'improve_low_margin_items', params: { margin_threshold: 0.2 } }, { key: 'grow_repeat_purchases' }, { key: 'bundle_frequent_pairs', params: { min_support: 3 } },
  ],
  integrations: ['csv_excel', 'shopify', 'meta_ads', 'sandbox_store', 'sandbox_meta', 'sandbox_meta_ads', 'sandbox_tiktok_ads', 'sandbox_delivery'],
  rolePresets: BASE_ROLES,
  aiDefaults: BASE_AI_DEFAULTS,
  specialists: ['finance_analyst', 'marketing_analyst', 'market_researcher', 'customer_analyst', 'product_analyst', 'operations_analyst', 'supplier_analyst', 'strategy_architect', 'risk_analyst', 'content_studio'],
  riskCategories: RISK_CATEGORIES.ecommerce,
  intakeGuidance: { spreadsheets: 'Orders, products, ad reports, delivery and finance exports', pdf: 'Supplier invoices, settlement and delivery reports', images: 'Product or delivery evidence, invoices', manual: 'secondary' },
  assistantExamples: ['Which campaigns bring delivered, profitable orders?', 'Why is ad spend rising without more profit?', 'Which delivery company fails most, and where?', 'Which COD amounts are still not collected?', 'What should our marketing priorities be next week?'],
  onboardingChecklist: ['connect_store', 'product_costs', 'delivery_providers', 'ad_accounts', 'expenses'],
};

const SME: Omit<EditionDef, 'id' | 'version' | 'selectable' | 'name'> = {
  profile: 'sme', industry: 'general',
  description: 'Multi-department company: clients and contracts, projects, invoicing, team and strategy.',
  businessModels: ['b2b', 'services'],
  modules: [...SHARED_TAIL, 'crm', 'projects', 'invoicing', 'suppliers', 'expenses'],
  home: '/',
  nav: [
    { group: 'Company', items: ['overview', 'profile', 'data', 'intelligence'] },
    { group: 'Departments', items: ['crm', 'projects', 'invoicing', 'services', 'suppliers', 'hr', 'market'] },
    { group: 'Growth & risk', items: ['opportunities', 'strategies', 'risk', 'assistant', 'performance'] },
    { group: 'Management', items: ['tasks', 'approvals', 'integrations', 'notifications', 'admin'] },
  ],
  terminology: { customer: 'client', product: 'service', transaction: 'invoice' },
  kpis: ['revenue', 'active_customers', 'avg_order_value', 'repeat_rate', 'expenses'],
  fieldSynonyms: { 'transaction.external_ref': ['invoice', 'invoice no', 'invoice number', 'facture', 'n° facture'], 'customer.name': ['client', 'client name', 'account', 'raison sociale'], 'line.quantity': ['hours', 'days', 'jours'] },
  opportunityTemplates: [
    { key: 'customer_concentration_risk', params: { share_threshold: 0.25 } }, { key: 'renew_contracts', params: { horizon_days: 90 } },
    { key: 'grow_high_margin_services' }, { key: 'collect_overdue_invoices' },
    { key: 'reactivate_inactive_customers', params: { inactivity_days: 180 } }, { key: 'reduce_top_expense_category' },
  ],
  integrations: ['csv_excel', 'sandbox_accounting'],
  rolePresets: BASE_ROLES,
  aiDefaults: BASE_AI_DEFAULTS,
  specialists: ['finance_analyst', 'customer_analyst', 'operations_analyst', 'supplier_analyst', 'market_researcher', 'strategy_architect', 'team_coordinator', 'risk_analyst'],
  riskCategories: RISK_CATEGORIES.sme,
  intakeGuidance: { spreadsheets: 'Finance, CRM, project and HR/admin records', pdf: 'Contracts, invoices, project and company documents', images: 'Signed documents and scanned records', manual: 'supported' },
  assistantExamples: ['Will cash cover the next 60 days?', 'Which projects are losing margin?', 'Which clients are up for renewal?', 'Which services earn the most?', 'Where does the business depend on one person or supplier?'],
  onboardingChecklist: ['client_list', 'invoices', 'service_catalog', 'projects', 'team'],
};

export const EDITIONS: EditionDef[] = [
  { id: 'shop', version: '2.0.0', name: 'Physical Shop', selectable: true, ...SHOP },
  { id: 'ecommerce', version: '2.0.0', name: 'E-commerce', selectable: true, ...ECOM },
  { id: 'sme', version: '2.0.0', name: 'General SME', selectable: true, ...SME },
  // Earlier editions stay valid for existing companies and map onto a profile.
  { id: 'universal-starter', version: '1.1.0', name: 'General SME', selectable: false, ...SME },
  { id: 'retail', version: '1.1.0', name: 'Physical Shop', selectable: false, ...SHOP },
  { id: 'services', version: '1.1.0', name: 'General SME', selectable: false, ...SME },
];

export function getEdition(id: string): EditionDef {
  const e = EDITIONS.find((x) => x.id === id);
  if (!e) throw new Error(`Unknown edition ${id}`);
  return e;
}

/** Default accountability, approval, AI and risk policy; stored per tenant in tenants.settings and editable. */
export const DEFAULT_TENANT_SETTINGS = {
  accountability: { periodDays: 30, orangeAt: 3, redAt: 5, graceHours: 24 },
  approvals: { internalWriteRequiresApproval: false, preApprovals: [] as { kind: string; maxRisk: number }[] },
  ai: { fullAccess: null as null | { enabledBy: string; acknowledgedAt: string } },
  retention: { deletedFileRetentionDays: 30 },
  risk: {
    thresholds: { moderate: 5, high: 10, critical: 17 },      // score = likelihood × impact (1–25)
    notifyFrom: 'high' as 'moderate' | 'high' | 'critical',  // in-platform alert threshold
    emailFrom: 'critical' as 'high' | 'critical' | 'never',
    weeklySummary: true,
    shop: { minStockDaysCover: 7, slowMoverDays: 45, expiryWarningDays: 14 },
  },
};
