# Classory — Reference-Driven Replication Audit (Phase 1)

This document records the structured comparison between the reference `https://classory.app/` materials (Firecrawl scrape, URL discovery, and the screen recording navigation/workflow evidence) and our existing Classory codebase.

---

## Status Classification Legend

- **Confirmed from reference · Existing in our code**: Evidenced in supplied reference materials and implemented end-to-end (UI + API + PostgreSQL) in our codebase.
- **Confirmed from reference · Partial in our code**: Evidenced in reference materials and partially implemented here (for example, embedded inside another route or missing a dedicated workflow/submenu).
- **Confirmed from reference · Missing functionality**: Evidenced in reference navigation/materials, not yet implemented in our codebase (documented honestly; never faked).
- **Confirmed from reference · Requires further reference recording**: Mentioned in reference navigation/marketing copy, requiring additional authenticated screen recordings to verify exact data structures, UI controls, and workflows before implementation.
- **Existing in our code (school-specific / governance)**: Features already active in our school workspace (`Proctoring`, `Group & Branches`, minor-privacy consent/export/erasure, `Parent View`) preserved without disruption.

---

## Phase A — Extracted Reference Specifications

### 1. Public Website Pages & Discovered URLs (Firecrawl)

| URL | Title / Evidence | Reference Role |
|---|---|---|
| `https://classory.app/` | Online Course Platform & LMS for India | Marketing landing page featuring interactive 3-step live academy preview (`python-for-beginners.classory.app`), feature highlights, Clay AI showcase, Razorpay/UPI comparison, pricing tiers (`Hobby`, `Pro`, `Academy`, `Enterprise`), and institutional entry points. *(Note: By prior product directive, our workspace routes directly to school registration/login at `/login` and authenticated `/app/*`, without replicating marketing pricing pages inside the authenticated app.)* |
| `https://classory.app/features/` | LMS Features: Courses, Exams, Video & AI | Product overview: courses, classrooms, exams, Clay AI, secure video, drive, learning paths, CodeLoop, billing. |
| `https://classory.app/schools/` | Classory for Schools | School focus: after-bell daily practice, AI tutor, rapid test creation, weekly progress, skill programmes, school branding. |
| `https://classory.app/institutions/` | Classory for Schools and Colleges | After-the-lecture workflows, weekly progress per class, institutional setup. |
| `https://classory.app/universities/` | Universities & Colleges | Lecture follow-up tests, early warning, placement readiness & coding. |
| `https://classory.app/enterprise/` | Enterprise Plan | Yearly campus plan, multi-campus & compliance controls. |
| `https://classory.app/creators/` | Course Creators Selling Online | Live academies (`learn.classory.app`, `solderminds.classory.app`), 0% commission BYO Razorpay. |
| `https://classory.app/features/classrooms/` | Online Classrooms | Batch threaded discussions, shared materials, graded assignments, announcements. |
| `https://classory.app/features/paths/` | Learning Paths | Structured multi-course learning paths, gated prerequisites, progress tracking, AI boards. |
| `https://classory.app/onboarding/` | Get started | Self-serve branded workspace onboarding flow. |
| `https://classory.app/about/` | About Classory | Educator-first white-label mission. |
| `https://classory.app/contact` | Contact sales | Enterprise enquiry entry point. |
| `https://classory.app/login/` | Sign in | Branded tenant login screen (`learn.youracademy.com` white-label preview). |

### 2. Observed Authenticated Navigation & Sidebar Structure (Screen Recording Summary)

- **Main Navigation**: `Dashboard`, `Support`, `Organization`, `Brand Studio`
- **Learning Tools**: `Question Bank`, `Drive`, `Courses`, `Exam Manager`, `Skill Test`, `CodeLoop`, `Classroom`, `Clay AI`, `Learning Path`
- **Management**: `Analytics`, `Planners`
- **Organization (Submenu / Area)**: `People`, `Billing`, `Coupons`, `Transactions`, `Refund Requests`, `Plans`, `Features`, `AI Credits`, `Video Streaming`, `Storage`, `Marketing`, `Audit Log`, `Settings`
- **Brand Studio (Submenu / Area)**: `Pages`, `Resources`, `Brand Kit`, `Domain`, `Enquiries`

### 3. Dashboard Sections, Page Layouts & Component Hierarchy

- **Shell**: Left fixed navigation sidebar (collapsible section groups/submenus) paired with top contextual header bar (workspace identity, theme switch, profile/account controls) and responsive mobile navigation.
- **Dashboard Layouts**:
  - Leadership / Principal (`PrincipalDashboard`): KPI stat row (`students practising`, `tests taken`, `need attention`), visual class-level bar comparison chart + `Flagged today` early warning panel, `Class · subject status` table, multi-branch/group comparison cards.
  - Student (`StudentHomePage`): Greeting + streak indicator, `Today's Task` checklist + inline daily quiz runner, `Announcements` list, `Current standing` rank + school leaderboard.
  - Parent (`ParentViewPage`): Student summary cards (tests completed, practised days), subject mastery bars, weekly practice effort chart, minor privacy consent & JSON export controls.
  - Teacher (`TeacherExamsPage`): Segmented tool workbench (`AI Test Generator`, `Exam Builder`, `AI Grading`, `Papers & PDF`).
- **Component Patterns**: Rounded clean bordered cards (`classory-card`), segmented pill-free tab groups, tabular numerals for all scores/KPIs/tables, inline expandable creators, filter toolbars (search + dropdown selects + role/subject toggles), and modal/popover dialogs (`Legal Modal`, `Clay AI Context Picker`, `Workspace Profile Menu`).

### 4. Branding, Typography, Colours, Spacing & Theme

- **Typography**: `Outfit` (`300–700`) UI display & body font + `JetBrains Mono` (`400–500`) tabular monospace for codes, timestamps, hex codes, and logs.
- **Palette**:
  - Primary brand teal: `#1A6560` (`--teal-900`) and `#2BA89A` (`--teal-500`), tint `#E6F4F2` (`--teal-50`) — dynamically overridable per school tenant via `computeTenantThemeVars()`.
  - Ink & Surfaces (Light): `#1C2530` ink, `#FFFFFF` elevated card, `#F5F7F6` canvas, `#E3E8E6` borders, `#5B6670` muted text.
  - Dark Theme (`#0B1512` dark heritage base): Supports seamless Light/Dark mode switching across shell, cards, tables, and form controls while maintaining accessible contrast.
  - Semantic accents: `#F4A582` (`--coral`), `#D63E1F` / `#FDEDE8` warning/alert (`--red` / `--red-50`).

### 5. Visible Workflows, Role Interfaces & Clay AI Behaviour

- **Visible Authenticated Workflows (Reference)**:
  - CSV bulk user upload with role/parent linking and role filtering (`Students`, `Teachers`, `Administrators`).
  - Brand Studio page/template selection & Brand Kit + custom subdomain/domain configuration.
  - Question bank CRUD & filtering.
  - Course creation, chapter progression, and structured learning path tracking.
  - Timed exam creation, configuration (negative marking, shuffle, tab lock), and publishing.
  - Light and dark theme toggling.
- **Roles Confirmed**: `Principal`, `Correspondent` (Organization/Admin), `Teacher` (Faculty), `Student`, `Parent / Guardian`.
- **Clay AI**:
  - Marketing claims include Lesson/Simulation/Story/Charts/Creative modes, AI website builder, and printable Word/PDF worksheets (`Requires further reference recording` for exact authenticated UI if desired).
  - Confirmed working in our app: 24/7 context-aware doubt chat (`ClayAiPage`) grounded in school's uploaded teacher lessons via `/api/clay/ask` + chapter context picker (`+` popover), `AI Test Generator` (`/api/teacher/tests/generate`), and `AI Rubric Grading` (`/api/teacher/grading/evaluate`) via `@google/genai` with strict school-admin `aiEnabled` kill-switch.

---

## Phase B — Existing Application Audit

| Reference section | Existing implementation | Gap | Proposed change | Status |
|---|---|---|---|---|
| **Main · Dashboard** | Role-branched at `/app` (`PrincipalDashboard`, `TeacherExamsPage`, `StudentHomePage`, `ParentViewPage`). Real metrics from PostgreSQL (`/api/principal/overview`, `/api/student/home`, `/api/parent/overview`). | No unified desktop top workspace bar above dashboard content; sidebar flatly names `Dash` outside contextual header. | Phase 1: Refine desktop workspace header bar (page title/breadcrumb, theme toggle, profile menu) and polish dashboard spacing/dark-mode contrast. | Confirmed from reference · Existing in our code |
| **Main · Support** | None in app (`/api/leads` exists for sales enquiry only). | No in-app Support ticket/helpdesk page or backend schema. | Document gap; do not add fake support ticket form until reference recording is supplied. | Confirmed from reference · Missing functionality |
| **Main · Organization** | Split across `/app/directory` (members), `/app/branding` (branding/domain/plans/features/audit logs), `/app/group` (multi-campus). | Not grouped under an `Organization` sidebar submenu with clear sub-item navigation (`People`, `Plans & Features`, `Audit Log`, `Settings`). | Phase 1: Organize existing working admin routes cleanly under a collapsible `Organization` navigation group linking to real pages (`/app/directory`, `/app/branding#features`, `/app/branding#audit-log`, `/app/branding`, `/app/group`). | Confirmed from reference · Partial in our code |
| **Main · Brand Studio** | Partially handled in `/app/branding` (white-label identity, logo upload, primary/accent/coral colors, custom domain/subdomain, hide Classory badge, Privacy & Terms). | Lacks dedicated visual `Pages` builder, `Resources` manager, and `Enquiries` inbox UI shown in Brand Studio submenu. | Phase 1: Surface Brand Kit & Domain links cleanly to `/app/branding` (`#brand-kit`, `#domain`); document `Pages`, `Resources`, `Enquiries` as requiring further recording. | Confirmed from reference · Partial in our code |
| **Learning · Question Bank** | Implemented at `/app/question-bank` (`QuestionBankPage.tsx`), CRUD + search + subject/chapter/difficulty/type filters via `/api/teacher/questions`. | Grouped inside generic `Space` drawer rather than dedicated `Learning Tools` sidebar section. | Phase 1: Move under `Learning Tools` sidebar group; preserve full CRUD and inline edit workflows. | Confirmed from reference · Existing in our code |
| **Learning · Drive** | Implemented at `/app/drive` (`DrivePage.tsx`), school shared & personal folders, 5 MB file upload / handout creation, signed download links, rename/share/delete via `/api/drive/*`. | Grouped inside generic `Space` drawer; lacks tenant quota/storage breakdown metrics. | Phase 1: Surface directly under `Learning Tools` sidebar group and harmonize light/dark card styling. | Confirmed from reference · Existing in our code |
| **Learning · Courses** | Implemented at `/app/courses` (`CoursesPage.tsx`), curriculum & free skill programme filters, watermarked chapter viewer, checkpoint micro-quizzes, printable completion certificates (`/api/courses/*`). | Minor UI contrast improvements needed for dark mode; course builder supports single initial chapter creation in UI. | Phase 1: Keep under `Learning Tools`; polish dark-mode card/viewer consistency. | Confirmed from reference · Existing in our code |
| **Learning · Exam Manager** | Implemented at `/app/exams` (`TeacherExamsPage` for staff: AI Generator, Exam Builder, AI Grading, Printable Papers/PDF; `ExamRunnerPage` for students: countdown, 30s autosave, tab-lock, idempotent submit, consent-gated proctoring). | Labeled `Exams` in flat nav; sub-tabs live cleanly inside `TeacherExamsPage`. | Phase 1: Label cleanly under `Learning Tools` (`Exams / Exam Manager`) preserving role-based routing. | Confirmed from reference · Existing in our code |
| **Learning · Skill Test** | Partial: `CoursesPage` includes `Free Skill Programmes` filter (`category === 'skill_programme'`) and classrooms include daily chapter quizzes. | No standalone `/app/skill-test` module or skill assessment catalog. | Document exact gap; require reference recording before designing standalone Skill Test flows. | Confirmed from reference · Partial in our code |
| **Learning · CodeLoop** | Implemented at `/app/codeloop` (`CodeLoopPage.tsx`), Monaco editor + plain fallback, Python/JS/Java/C++, visible & hidden test cases, staff problem creator, isolated external runner API + staff/dev mock preview (`/api/codeloop/*`). | None structurally for Phase 1; minor dark-theme form/panel polish. | Phase 1: Place under `Learning Tools` sidebar group; keep feature flag & runner safety intact. | Confirmed from reference · Existing in our code |
| **Learning · Classroom** | Implemented at `/app/classrooms` & `/app/classrooms/:subjectKey` (`ClassroomsPage.tsx`, `SubjectWorkspace.tsx`), 4 core subjects + Materials (`NCERT`/`OSWAAL`/`SL Arora`/`All in ONE`), PYQ MCQs & Writings, Daily Quiz, Grades, Class Feed & Roster CSV/Parent Link. | Minor dark-mode input/button surface updates needed. | Phase 1: Place in primary `Learning Tools` / `Dashboard` workflow preserving subject deep links. | Confirmed from reference · Existing in our code |
| **Learning · Clay AI** | Implemented at `/app/clay` (`ClayAiPage.tsx`), lesson-grounded Q&A (`/api/clay/ask`), teacher lesson selector popover, `?topic=` deep-link from Materials/PYQs, clear chat, school `aiEnabled` enforcement. | Marketing mentions Lesson/Simulation/Story/Charts/Creative & AI website builder (`Make` modes); not yet recorded in authenticated UI. | Phase 1: Elevate in `Learning Tools` & harmonize dark mode composer/messages; document extended Clay modes for future phase. | Confirmed from reference · Partial in our code |
| **Learning · Learning Path** | Partial: Backend `/api/learning-paths` + `learningPaths` Drizzle table exist; `CoursesPage` renders tracked paths & earned credentials at bottom of page. | No standalone Learning Path creator UI or `/app/learning-paths` sidebar destination. | Document gap; link/note existing section in `Courses` and schedule standalone creator after recording inspection. | Confirmed from reference · Partial in our code |
| **Management · Analytics** | Implemented at `/app/analytics` (`AnalyticsPage.tsx`), KPI cards, chapter mastery breakdown, early-warning student flags, reteach alert dispatch (`/api/analytics/*`), exam integrity log. | Grouped inside generic `Space` drawer. | Phase 1: Move to dedicated `Management` sidebar group; refine chart/card dark-mode styling. | Confirmed from reference · Existing in our code |
| **Management · Planners** | None (upcoming campus modules live on read-only `/app/coming-next` roadmap). | No lesson/timetable planner workflow or calendar backend implemented. | Document gap honestly; keep `/app/coming-next` clearly separated under Management/Roadmap. | Confirmed from reference · Missing functionality |
| **Organization · People** | Implemented at `/app/directory` (`DirectoryPage.tsx`), role tabs (`All`/`Staff`/`Students`/`Parents`), search, Add Staff/Student/Parent, CSV Bulk Import (`/api/admin/members*`), 2-click delete confirmation, school link copy. | Grouped under `Space` as `Staff & Students`. | Phase 1: Surface under `Organization -> People` (`Staff & Directory`) with preserved workflow. | Confirmed from reference · Existing in our code |
| **Organization · Billing** | None. | No Razorpay/UPI billing checkout, invoices, or payment webhooks. | Document gap; requires reference recording and explicit scope approval before payment work. | Confirmed from reference · Requires further reference recording |
| **Organization · Coupons** | None. | No promo/discount coupon schema or management UI. | Document gap. | Confirmed from reference · Requires further reference recording |
| **Organization · Transactions** | None. | No payment transaction ledger. | Document gap. | Confirmed from reference · Requires further reference recording |
| **Organization · Refund Requests** | None. | No refund queue/approval workflow. | Document gap. | Confirmed from reference · Requires further reference recording |
| **Organization · Plans** | Implemented inside `/app/branding` (`enterprise_premium` vs `enterprise_basic` plan selector persisted to `tenants.plan`). | Reference shows creator/academy tiers (`Hobby`/`Pro`/`Academy`/`Enterprise`) and standalone `Plans` view. | Phase 1: Link/anchor `Organization -> Plans & Features` directly to `/app/branding#features`; document billing tier gap. | Confirmed from reference · Partial in our code |
| **Organization · Features** | Implemented inside `/app/branding` (`aiEnabled`, `codeLoopEnabled`, `proctoringEnabled`, `allowSelfSignup`, `hideClassoryBranding`, retention policy). | Bundled on single Branding scroll page. | Phase 1: Add clear section anchor `#features` on `/app/branding` and link cleanly under `Organization`. | Confirmed from reference · Existing in our code |
| **Organization · AI Credits** | None (`aiEnabled` boolean governance exists, no metered credit quota ledger). | No per-tenant AI credit wallet or token usage tracking. | Document gap; requires reference recording. | Confirmed from reference · Requires further reference recording |
| **Organization · Video Streaming** | Partial: Watermarked protected lesson viewer exists in `CoursesPage.tsx`; no dedicated HLS/4K bandwidth analytics or streaming manager. | No dedicated streaming asset/bandwidth settings page. | Document gap; requires reference recording. | Confirmed from reference · Requires further reference recording |
| **Organization · Storage** | Partial: `DrivePage` shows `storageBackend` (`postgres_blob_store` / GCS) and file sizes. | No dedicated organization storage quota dashboard or billing meter. | Document gap; requires reference recording. | Confirmed from reference · Requires further reference recording |
| **Organization · Marketing** | Partial backend only (`POST /api/leads` endpoint & `demo_leads` table). | No marketing campaigns, pixels, or CRM UI inside `/app/*`. | Document gap; requires reference recording. | Confirmed from reference · Requires further reference recording |
| **Organization · Audit Log** | Implemented inside `/app/branding` (`GET /api/admin/audit-logs`, `audit_logs` table, actor/role/action/target/timestamp table). | Located at bottom of `BrandingAdminPage` without direct nav jump. | Phase 1: Add section anchor `#audit-log` on `/app/branding` and expose sub-item under `Organization`. | Confirmed from reference · Existing in our code |
| **Organization · Settings** | Implemented inside `/app/branding` (school details, policies, privacy consent registry, student JSON export & right-to-erasure). | Shared with Brand Kit on `/app/branding`. | Phase 1: Expose `Settings` under `Organization` pointing cleanly to `/app/branding#privacy`. | Confirmed from reference · Existing in our code |
| **Brand Studio · Pages** | None (public landing page was previously removed in favor of direct school onboarding/login). | No authenticated CMS/page-template builder in `/app/*`. | Document gap; requires reference recording before implementing page templates UI. | Confirmed from reference · Requires further reference recording |
| **Brand Studio · Resources** | None in Brand Studio (`Drive` & `Classrooms` handle academic notes). | No marketing/public resource library manager. | Document gap; requires reference recording. | Confirmed from reference · Requires further reference recording |
| **Brand Studio · Brand Kit** | Implemented inside `/app/branding` (school short/full name, logo upload/reset, 3-color palette pickers, hide Classory badge). | Shares `/app/branding` with Governance/Settings. | Phase 1: Expose `Brand Kit` under `Brand Studio` submenu pointing cleanly to `/app/branding#brand-kit`. | Confirmed from reference · Existing in our code |
| **Brand Studio · Domain** | Implemented inside `/app/branding` (`subdomain` / custom web address input, host/query resolution via `/api/public/school-context`). | DNS CNAME verification check workflow not yet implemented. | Phase 1: Expose `Domain` under `Brand Studio` submenu pointing to `/app/branding#domain` and document CNAME verification gap. | Confirmed from reference · Partial in our code |
| **Brand Studio · Enquiries** | Backend `demo_leads` table exists (`POST /api/leads`), no authenticated admin inbox UI. | No authenticated enquiries list/status table (`GET /api/leads` gated to admin). | Document gap; requires reference recording. | Confirmed from reference · Requires further reference recording |
| **Workflow · Light & Dark Themes** | Not implemented (`src/index.css` had light-only `:root` tokens and static white cards). | No `@custom-variant dark`, no semantic dark surface/border/text CSS tokens, no theme switcher UI. | **Phase 1 Core Deliverable**: Implement CSS token-based Light/Dark theme (`@custom-variant dark`), persistent `ThemeContext`, header toggle control, and semantic surface styles across shell, forms, tables, and dashboards. | Confirmed from reference · Missing functionality -> Implementing in Phase 1 |
| **School Governance Extras (Existing)** | `/app/proctoring` (`ProctoringPage`), `/app/group` (`GroupLibraryPage`), `/app/coming-next` (`ComingNextPage`), minor-privacy JSON export & erasure. | Not explicitly named in creator-focused recording menu, required for our school tenants. | Preserve 100% under `Management` (`Proctoring`, `Roadmap`) and `Organization` (`Group & Campuses`, `Privacy & Settings`). | Existing in our code (school-specific / governance) |

---

## Phase 1 Implementation Plan (Incremental Scope)

In accordance with **Phase C** and **Phase D**, Phase 1 focuses strictly on the application shell, navigation hierarchy, header/workspace controls, dashboard polish, typography/spacing consistency, Light/Dark theme parity, and responsive behavior—**without inventing unverified features or breaking any existing school workflow**:

1. **Theme Foundation (`src/index.css`, `src/context/ThemeContext.tsx`)**:
   - Add `@custom-variant dark (&:where(.dark, .dark *));` directly beneath `@import "tailwindcss";`.
   - Convert hardcoded surface/text/border colors to semantic CSS variables (`--surface`, `--surface-elevated`, `--surface-muted`, `--ink`, `--grey-text`, `--grey-border`, `--teal-soft`) with calibrated `.dark` values matching `#0B1512` heritage canvas while preserving per-school `computeTenantThemeVars()` overrides and WCAG contrast in both modes.
2. **Main Application Shell, Sidebar & Submenus (`src/components/AppShell.tsx`)**:
   - Organize sidebar into crisp, reference-aligned, role-filtered collapsible sections:
     - **Main**: `Dashboard` (`/app`)
     - **Learning Tools**: `Classrooms`, `Courses & Paths`, `Question Bank`, `Exam Manager`, `CodeLoop Lab`, `Drive`, `Clay AI`
     - **Management**: `Analytics`, `Proctoring`, `Roadmap` (`/app/coming-next`)
     - **Organization** *(Admin/Staff where permitted)*: `People` (`/app/directory`), `Plans & Features` (`/app/branding#features`), `Audit Log` (`/app/branding#audit-log`), `Settings & Privacy` (`/app/branding#privacy`), `Group & Campuses` (`/app/group`)
     - **Brand Studio** *(Admin)*: `Brand Kit` (`/app/branding#brand-kit`), `Domain` (`/app/branding#domain`)
   - Auto-expand the active navigation group on route navigation and allow smooth toggling.
   - Enhance Mobile navigation (`mobileTabs` + compact `More` sheet drawer) so mobile users can reach every permitted section cleanly plus switch Light/Dark themes without overflow.
3. **Desktop Workspace Header & Profile Menu (`src/components/AppShell.tsx`)**:
   - Single streamlined top bar displaying the current section breadcrumb, school subdomain/role indicator, a real **Light/Dark Theme Switch**, and an interactive **Workspace Profile Menu** popover (user identity, role badge, email verification control if unverified, quick jumps to Directory/Brand Kit for admins, Sign out all devices, Sign out).
4. **Cross-Page Visual & Dark Mode Consistency**:
   - Update `classory-card`, native inputs/selects/textareas, tables, buttons, and key page components (`PrincipalDashboard`, `StudentHomePage`, `DirectoryPage`, `BrandingAdminPage`, `ClassroomsPage`, `SubjectWorkspace`, `CoursesPage`, `TeacherExamsPage`, `ExamRunnerPage`, `QuestionBankPage`, `DrivePage`, `CodeLoopPage`, `ClayAiPage`, `AnalyticsPage`, `ProctoringPage`, `GroupLibraryPage`, `ParentViewPage`, `ComingNextPage`, `LoginPage`) so `bg-white` and border utilities adapt seamlessly between Light and Dark themes.

---

## Phase 2 — Authenticated Recording Analysis & Implementation Update

Phase 2 inspected all 181 extracted frames (`videotoimg-frame-0001` through `videotoimg-frame-0181`) from the authenticated Classory session and mapped evidenced workflows against our PostgreSQL/Drizzle/Express/React codebase.

### Phase 2 Companion Documents
- **Full Visual & Workflow Specification**: `docs/CLASSORY_PHASE2_REFERENCE.md`
- **6-Column Gap & Implementation Matrix**: `docs/CLASSORY_PHASE2_IMPLEMENTATION_MATRIX.md`

### Key Gaps Resolved in Phase 2
1. **Profile & Settings Hub (`/app/profile`)**: Added contextual 5-section workspace (`Profile` bio/designation/department/subjects taught, `Account` preferences & privacy toggles, `Sentinel` security gauge + real password change + sign out all devices, `Certificates` viewer/print, and `Notifications` inbox), paired with topbar `Notifications` bell popover (`All | Unread`).
2. **Management · Planners (`/app/planners`)**: Added `planner_items` PostgreSQL table, calendar feed merger combining custom user/school events & tasks with scheduled exams and classroom assignments, mini-month navigator, `Today` counters, `Calendars` category filter list, and `Month | Week | Day | Agenda` views.
3. **Learning · Skill Test (`/app/skill-test`)**: Added `skill_topics` PostgreSQL table, 2x2 KPI metrics, `Daily Challenge` banner card linking to active practice, and searchable `Topic Libraries` CRUD for staff (with zero Brain Games sections).
4. **Learning · Learning Path (`/app/learning-paths`)**: Added dedicated `LearningPathsPage` with `My Paths | Analytics` views and a contextual step builder (`Basic info` w/ skills tags & study duration, `Overview` w/ 5 `Page design` styles & 6 color presets, `Structure & content`, `Publish`) backed by `POST/PUT/DELETE /api/learning-paths`.
5. **Existing Module Enhancements**:
   - `PrincipalDashboard`: Added `Launch checklist`, 6-card `Your institute` live-count grid, and recent `Audit log` feed.
   - `CoursesPage`: Added `Analytics` tab backed by `/api/courses/analytics`, multi-chapter contextual course builder, and visibility/language/instructor fields.
   - `TeacherExamsPage`: Added 4 top KPI cards (`Live Now`, `Opening / Drafts`, `Submissions`, `Grades Held`), quick duration chips (`30–180 min`), and `Raw | Split | Preview` exam instructions editor.
   - `DrivePage`: Added Drive storage quota meter displaying used MB out of school workspace limit.
   - `BrandingAdminPage`: Added tenant-scoped `Enquiries` inbox (`#enquiries`) and category/search filters on `Audit Log` (`#audit-log`).

### Preserved Exclusions & Honest Unknowns
- **Excluded per Product Directives**: Public SaaS marketing landing page, `"Select your school"` picker on login, NEET/JEE modules, and Brain Games modules remain omitted.
- **Not Implemented / Unknown due to Insufficient Evidence**: Creator Razorpay billing (`Billing`, `Coupons`, `Transactions`, `Refund Requests`, `Plans` creator pricing), `AI Credits` wallet, `Video Streaming` bandwidth meter, `Marketing` pixels, `Support` ticketing, and `Brand Studio -> Resources` (only skeleton frames visible).
