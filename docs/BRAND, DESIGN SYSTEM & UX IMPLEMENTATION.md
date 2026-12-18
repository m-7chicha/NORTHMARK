# SME GROWTH INTELLIGENCE — BRAND, DESIGN SYSTEM & UX IMPLEMENTATION

## MISSION

You are the Lead Product Designer, Design Systems Architect and Senior Frontend Engineer.

Implement the official brand identity and complete UI/UX design system for the SME Growth Intelligence platform.

The approved brand direction is:

**INTELLIGENT TEAL**
- Deep Teal: `#153B3A`
- Growth Teal: `#167A73`
- Signal Lime: `#BFE66B`
- Warm Canvas: `#F4F5EF`
- White: `#FFFFFF`
- Mist: `#E5EAE5`
- Graphite: `#263432`
- Deep Ink: `#101D1C`

Brand promise:

**See beyond the numbers. Understand your business. Discover opportunities. Drive sustainable growth.**

Brand personality:
- Intelligent
- Decisive
- Grounded
- Ambitious
- Trustworthy
- Accessible

The platform must look like a premium business growth intelligence product, not a generic AI dashboard, ERP or accounting application.

---

# 1. FIRST: INSPECT BEFORE IMPLEMENTING

1. Read `sme_growth_intelligence_core_spec.md`.
2. Inspect the existing repository and identify its actual framework, routing, styling, dependencies and component architecture.
3. Preserve existing working functionality.
4. Identify existing UI libraries before adding dependencies.
5. Do not introduce a second component system if the project already has a compatible foundation.
6. Create a design-system implementation plan, then start implementing it.

Do not stop after producing a design document.

# 2. OFFICIAL DESIGN LANGUAGE

## Color tokens

Create centralized semantic CSS variables.

### Brand
- `--brand-deep: #153B3A`
- `--brand-primary: #167A73`
- `--brand-accent: #BFE66B`
- `--brand-accent-foreground: #153B3A`

### Light theme
- `--background: #F4F5EF`
- `--surface: #FFFFFF`
- `--surface-secondary: #EDF0E9`
- `--foreground: #263432`
- `--muted-foreground: #687773`
- `--border: #E0E6DF`
- `--input: #E0E6DF`
- `--ring: #167A73`

### Dark theme
- `--background: #101D1C`
- `--surface: #172725`
- `--surface-secondary: #203532`
- `--foreground: #F4F5EF`
- `--muted-foreground: #B2C2BB`
- `--border: #304642`
- `--input: #304642`
- `--ring: #66B8AA`

### Semantic states
- Success: `#23865D`
- Warning: `#D99032`
- Critical: `#D84F55`
- Information: `#477FC5`
- Neutral: `#7C8984`

Semantic colors must never be confused with brand colors.

Signal Lime is reserved for important growth signals, selected highlights and carefully chosen emphasis. Do not use it for every button or card.

Validate text and control contrast. Adjust foreground combinations where necessary to meet WCAG 2.2 AA.

Never rely on color alone to communicate a status.

## Typography

- Manrope: headings, titles and brand expression.
- Inter: interface, body text, tables and data.
- IBM Plex Sans Arabic: Arabic language support.

Use tabular numerals for financial values, KPIs and dates.

Support English, French and Arabic. Arabic must have genuine RTL layouts, not simply right-aligned text.

## Shape and spacing

- Base spacing: 4px.
- Standard card radius: 12px.
- Input radius: 8px.
- Dialog radius: 16px.
- Button height: 40px standard.
- Minimum practical touch target: 44px.
- Borders: subtle and consistent.
- Shadows: restrained.
- Animations: 150–220ms, only when they improve feedback or orientation.

## Brand graphic language

Use:
- Connected geometric structures.
- Directional paths.
- Subtle network patterns.
- Structured grids.
- Evidence and growth-inspired visual motifs.

Avoid:
- Generic AI stars.
- Robot illustrations.
- Excessive gradients.
- Excessive glassmorphism.
- Unnecessary 3D elements.
- Decorative charts without real data.

The logo must be an independent asset and component. Do not treat a text heading as the logo.

If a finalized vector logo does not exist, create a temporary geometric brand mark and document it as provisional. Do not pretend an AI-generated mockup is a production-ready SVG logo.

---

# 3. REQUIRED LIBRARY STRATEGY

Use this stack when compatible with the existing application.

## Core UI

**shadcn/ui**
- Primary component foundation.
- Components are owned by the project and customized to the brand.
- Use semantic theme variables.
- Maintain a centralized component directory.

Official documentation: https://ui.shadcn.com/

**Base UI**
- Use as the shadcn primitive foundation for a new compatible implementation.
- Radix remains acceptable where the existing project already uses it.
- Do not mix primitive engines unnecessarily.

**Tailwind CSS**
- Layout, responsive behavior and design-token utilities.
- Avoid scattered arbitrary colors and one-off styling.
- Use design tokens instead of hardcoded colors in components.

**Lucide**
- Consistent outline icon system.
- Use meaningful icons with accessible labels.
- Do not use emoji as substitutes for functional interface icons.

## Business data and interaction

**TanStack Table**
- Sorting.
- Filtering.
- Pagination.
- Column visibility.
- Column resizing.
- Row selection.
- Grouping.
- Server-side data integration.

**React Hook Form + Zod**
- Form state.
- Validation.
- Error handling.
- Multi-step onboarding.
- Conditional forms.

**Recharts**
- Business performance charts.
- Revenue and margin trends.
- Channel comparisons.
- Strategy performance.
- KPI visualizations.

**dnd-kit**
- Drag-and-drop file intake.
- Task board interactions.
- Reordering where appropriate.

Only install libraries that are actually needed.

## UX principles to adopt from Clarity and Fluent

Use their enterprise usability principles:
- Clear information hierarchy.
- Predictable interaction patterns.
- Accessible controls.
- Consistent data tables.
- Understandable feedback.
- Structured empty states.
- Clear form validation.
- Efficient handling of complex workflows.

Do not install the Clarity component system alongside shadcn/ui. We are adopting relevant design principles, not combining competing component libraries.

Microsoft Clarity analytics is optional and must not be confused with the Clarity Design System.

---

# 4. THE NON-TECHNICAL USER PRINCIPLE

This is the most important UX requirement.

The platform is technically sophisticated, but the user should never need technical knowledge to access its capabilities.

**Simplify the interaction, not the product's power.**

A shop owner must be able to use advanced business intelligence without understanding databases, integrations, AI agents, schemas, APIs or analytics terminology.

## Progressive disclosure

Organize complexity into three levels:

### Level 1 — Everyday use

For normal business owners:
- Understand the business situation.
- Upload documents.
- See important opportunities.
- Approve recommendations.
- Assign tasks.
- Review results.

### Level 2 — Guided control

For managers and operators:
- Configure departments.
- Connect platforms.
- Customize business objectives.
- Review AI findings.
- Manage strategies.
- Configure workflows.
- Manage permissions.

### Level 3 — Advanced control

For experienced administrators:
- Detailed integrations.
- Advanced data mappings.
- AI specialist permissions.
- Custom KPI definitions.
- Advanced automation.
- Audit history.
- Data quality rules.
- Configuration and administration.

All three levels must access the same underlying product capabilities, subject to their actual permissions.

Do not create a restricted beginner product and a powerful expert product. Provide a simple starting experience with the option to reveal deeper controls.

---

# 5. UX RULES FOR EVERY SCREEN

Every screen must answer these questions:

1. Where am I?
2. What am I looking at?
3. Why does this matter?
4. What can I do next?
5. What happens if I do it?

## Language

Use plain business language.

Prefer:
- "Connect your sales system" instead of "Configure an API integration".
- "Review the information we found" instead of "Validate extracted entities".
- "Potential profit improvement" instead of unexplained analytical terminology.
- "Give the AI permission to review sales" instead of "Grant specialist-level Analyze scope".

Advanced technical details can be available under "Advanced settings".

## Every workflow must provide

- Clear starting point.
- Visible progress.
- Short instructions.
- Sensible defaults.
- Validation before submission.
- Helpful error messages.
- Confirmation of successful completion.
- Ability to go back where safe.
- No unexplained technical failures.

Do not expose internal error messages, stack traces, database terminology or raw JSON to normal users.

## Empty states

Every section must explain:
- What this section does.
- Why it is useful.
- How to start.
- What will become available after setup.

Example:

"Your business intelligence is not ready yet.

Connect a sales platform or upload your business records. We'll organize the information and identify useful business patterns for you."

Provide an actionable button.

## Loading states

Use skeletons for page structures and clear progress indicators for long-running operations.

For file processing, display actual stages:
- Uploading.
- Reading.
- Understanding.
- Organizing.
- Reviewing.
- Completed.

Never show fabricated progress or pretend a process has finished.

---

# 6. APPLICATION SHELL

Create one consistent application shell.

## Navigation

- Dark Deep Teal sidebar.
- Brand logo and company name.
- Clearly grouped navigation.
- Active item highlighted in Growth Teal.
- Icons with readable labels.
- Collapsible navigation.
- Company and branch switcher.
- User profile and settings.
- Responsive mobile navigation.

Suggested navigation groups:

### Business
- Growth Overview
- Business Profile
- Business Data
- Business Intelligence

### Intelligence
- Market Intelligence
- Customer Intelligence
- Product & Revenue Intelligence
- Opportunities

### Execution
- Growth Strategies
- Execution Center
- Tasks & Team

### Management
- Connected Platforms
- Performance & Evidence
- Notifications
- Administration

Navigation visibility must respect permissions and enabled modules.

Do not make the sidebar excessively dense.

## Header

Include:
- Current page context.
- Global search.
- Notifications.
- Company/branch context where appropriate.
- User menu.

Global search should eventually support searching authorized business records, opportunities, strategies and tasks.

---

# 7. SIGNATURE PRODUCT EXPERIENCES

Build dedicated reusable components for the platform's core concepts.

## A. Universal AI Intake

The central upload experience must be exceptionally simple.

The user should be able to drag and drop any supported business file or select it manually.

Do not require the user to choose a category before uploading.

Display:
- Supported formats.
- Upload status.
- Actual processing status.
- Detected document type after analysis.
- Extracted information preview.
- Confidence and warnings.
- Duplicate or conflicting information.
- Review and approval controls.

Allow users to inspect and correct extracted information.

Keep the original file and its source lineage.

## B. Business Pulse

Present the business situation in understandable language.

Show:
- Important business indicators.
- What is improving.
- What requires attention.
- Significant changes.
- Data freshness.
- Missing information.

Every indicator must show its period and data context.

## C. Intelligence Finding

Every AI finding should display:
- What was discovered.
- Why it matters.
- Evidence.
- Relevant date range.
- Confidence.
- Estimated impact.
- Limitations.
- Recommended next action.

Separate verified facts from estimates and hypotheses.

## D. Growth Opportunity

Show:
- Opportunity title.
- Business category.
- Explanation.
- Potential impact range.
- Confidence.
- Required cost and effort.
- Risks.
- Supporting evidence.
- Recommended next action.

Use Signal Lime carefully to distinguish meaningful opportunities.

## E. Growth Path

Create a clear visual journey:

Discover → Understand → Plan → Approve → Execute → Measure.

Users must always understand the current stage.

## F. Approval Gate

For important AI or external actions, show:
- What will happen.
- Which records or channels will be affected.
- Expected consequences.
- Cost where applicable.
- Risks.
- Approve, reject or edit actions.

Never hide the consequences of an action behind a generic confirmation button.

---

# 8. GUIDED BUSINESS ONBOARDING

Build an onboarding experience for a non-technical business owner.

Use progressive steps:

1. Create the company workspace.
2. Enter the business name and location.
3. Select the closest business type.
4. Explain the business model in simple language.
5. Choose business objectives.
6. Add branches and departments if applicable.
7. Upload available business information or connect a platform.
8. Invite team members if desired.
9. Review the generated business profile.
10. Enter the Growth Overview.

Allow skipping optional steps.

Do not make integrations mandatory before the user can enter the product.

Use examples and contextual help to explain unfamiliar concepts.

The AI may suggest profile information based on uploaded data, but the user must be able to review and correct it.

---

# 9. DATA TABLE EXPERIENCE

Tables are a central part of the platform.

Use a consistent table design across:
- Customers.
- Products and services.
- Transactions.
- Expenses.
- Suppliers.
- Employees.
- Tasks.
- Opportunities.
- Strategies.
- Integrations.
- Audit records.

Every table should provide appropriate combinations of:
- Search.
- Filters.
- Sorting.
- Pagination.
- Column customization.
- Bulk actions.
- Export where authorized.
- Empty states.
- Loading states.
- Error states.

Use plain-language filter labels and useful default views.

Never expose dozens of advanced filters immediately. Put advanced filtering behind an expandable control.

Preserve filters and pagination when navigating back to a table.

---

# 10. RESPONSIVE DESIGN AND ACCESSIBILITY

The platform must work on:
- Desktop.
- Laptop.
- Tablet.
- Mobile.

Desktop is the primary workspace, but mobile users must be able to review opportunities, approve actions, manage tasks, receive alerts and upload documents.

Implement:
- Keyboard navigation.
- Visible focus.
- Screen-reader labels.
- Semantic HTML.
- Accessible dialogs and menus.
- Adequate touch targets.
- WCAG 2.2 AA contrast.
- Reduced-motion support.
- Clear error identification.
- Responsive typography.
- Full RTL support.

Never communicate information through sound alone.

All important notifications must also have a visual and readable representation.

---

# 11. DARK AND LIGHT THEMES

Light mode is the default.

Dark mode must be fully designed, not a simple inversion.

Use semantic tokens so that components work correctly in both themes.

Persist user theme preference through the application's existing user-preference mechanism.

Check charts, data tables, dialogs, overlays, borders and status colors separately in both themes.

---

# 12. DESIGN SYSTEM DIRECTORY

Create a maintainable design-system structure appropriate to the existing repository.

Suggested organization:

- `design-system/tokens`
- `design-system/typography`
- `design-system/icons`
- `design-system/components`
- `design-system/patterns`
- `design-system/layouts`
- `design-system/accessibility`
- `design-system/ux-guidelines`

If the project uses a conventional React structure, map these responsibilities to its existing component and style directories rather than creating duplicate architecture.

Create reusable components for:
- Buttons.
- Inputs.
- Selects.
- Dialogs.
- Drawers.
- Cards.
- Badges.
- Tooltips.
- Dropdowns.
- Tabs.
- Tables.
- Filters.
- Pagination.
- Breadcrumbs.
- Alerts.
- Toasts.
- Skeletons.
- Empty states.
- Progress indicators.
- File upload.
- KPI cards.
- AI findings.
- Opportunity cards.
- Approval panels.
- Growth paths.

Document component variants and usage rules.

---

# 13. QUALITY GATES

Do not consider the design system complete until:

- All pages use shared design tokens.
- No random hardcoded brand colors remain.
- Shared components replace repeated one-off implementations.
- Every interactive element has a real action.
- Every screen has loading, empty, error and success states where relevant.
- Forms are understandable and validated.
- Advanced controls are progressively disclosed.
- All major workflows work on mobile.
- Arabic RTL is tested.
- Light and dark themes are tested.
- Keyboard navigation is tested.
- Contrast is checked.
- The UI is tested with realistic business data.
- No fake AI results are presented as actual findings.
- No permission-restricted action is visually or technically available to unauthorized users.

Create a design-system showcase or component catalog inside the project so developers can inspect the available components and their variants.

Run the existing test suite and relevant accessibility checks.

---

# 14. MOST IMPORTANT PRODUCT TEST

Test the product with three fictional user profiles:

1. A small physical shop owner who has never used business analytics software.
2. An e-commerce operator familiar with advertising and online sales.
3. An SME manager responsible for multiple departments and employees.

All three must be able to:
- Understand their business overview.
- Upload business files.
- Find an opportunity.
- Understand why the opportunity matters.
- Create or review a growth strategy.
- Approve an action.
- Assign and track work.
- Measure the outcome.

The first user must not need to understand technical terminology.

The third user must not lose access to advanced control.

**The objective is not to make the platform look simple. It is to make sophisticated business intelligence feel natural to use.**

START NOW: inspect the repository, establish the design tokens and shared component architecture, and implement the brand system in the actual application.
