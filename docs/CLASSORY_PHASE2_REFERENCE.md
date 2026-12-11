# Classory — Phase 2 Authenticated Reference Specification

This document reconstructs the authenticated workspace, navigation hierarchy, module layouts, forms, tables, multi-step builders, Light/Dark theme behavior, and explicit gaps observed across the 181 extracted frames (`videotoimg-frame-0001` through `videotoimg-frame-0181`) from `https://classory.app/`.

> **Scope & Preservation Note**: Per prior product rules for our multi-tenant school edition, our build preserves independent single-school registration (no SaaS marketing landing page, no school picker dropdown), excludes NEET/JEE and Brain Games modules, and excludes unverified Razorpay/creator billing/AI-credit/video-streaming/support flows until verified and explicitly approved. Desktop OS notifications (e.g., Windows WhatsApp toasts visible in frames `0165–0167`) are ignored.

---

## 1. Recording Frame Inventory

| Frame Range | Timestamp | Observed Area / Screen |
|---|---|---|
| `0001–0019` | `00:00–00:36` | Public Classory storefront & preview site (`python-for-beginners.classory.app`) — intentionally excluded from our school login entry per product directive. |
| `0020–0025` | `00:38–00:48` | Split login & onboarding registration view (OAuth + email auth). |
| `0026–0038` | `00:50–01:14` | Light Dashboard (`Managing workspace Ritesh-Vidayashram`), `Hobby trial` banner, `Launch checklist`, `Your institute` 6-card grid, `Recent institute activity`, `Audit log` feed, and Notifications popover (`All | Unread`). |
| `0039` | `01:16` | `Organization -> Audit Log` (category filter dropdown, grouped entries showing actor, action, details, and timestamps). |
| `0040–0053` | `01:18–01:44` | `Organization -> People` table, role filter (`Students`, `Teachers`, `Admins`), `+ Add Users` menu (`Create New User` modal & `Bulk Upload Users` CSV upload modal with sample template). |
| `0054–0055` | `01:46–01:48` | `Organization -> Refund Requests` (billing/refund shell; excluded as creator payment gateway is out of scope). |
| `0056–0059` | `01:50–01:56` | `Organization -> Features` (grouped toggle cards for AI Features, Assessments, Question Bank, Coding). |
| `0060–0066, 0166–0181` | `01:58–02:10, 05:30–06:00` | `Brand Studio -> Pages` (Dark & Light modes, template list, published site preview). |
| `0067–0068, 0070` | `02:12–02:14, 02:18` | `Brand Studio -> Resources` & `Enquiries` captured during loading skeletons (**Uncertain / Not Observable** exact field structure in video). |
| `0069` | `02:16` | `Brand Studio -> Domain` (custom subdomain & custom CNAME instructions). |
| `0071, 0077–0086` | `02:20, 02:32–02:50` | `Question Bank` list and 4-step `Create Question Bank` wizard (`Details`, `Questions`, `Tags`, `Review`). |
| `0072–0073, 0087–0090` | `02:22–02:24, 02:52–02:58` | `Drive` file repository, Collections/Folders, storage usage bar, and `+ New` action. |
| `0074, 0091–0104` | `02:26, 03:00–03:26` | `Courses` (`My Courses`, `Refunds`, `Analytics` + `+ New course v`), `Course Analytics` (5 KPI cards, 3 breakdown cards, 12-month `Course Creation Trend`), and `Create course` contextual builder (`COURSE`: `Details`, `Curriculum`, `Assessments`, `Certificate`, `Engagement`; `SELLING`: `Landing page`, `Pricing`). |
| `0075–0076, 0105–0111` | `02:28–02:30, 03:28–03:40` | `Exam Manager` (4 KPI cards: `LIVE NOW`, `OPENING THIS WEEK`, `SUBMISSIONS`, `GRADES HELD`; search/filter/sort) and 5-step `Create exam` builder (`Basics`, `Schedule & access`, `Sections & questions`, `Exam rules`, `Review & publish`; duration chips; Markdown `Raw | Split | Preview` instructions editor). |
| `0112–0113` | `03:42–03:44` | `Skill Test` (`TOTAL TOPICS`, `TOTAL LESSONS`, `ACTIVE TOPICS`, `SCHEDULED CHALLENGES`, dark `Daily Challenge` banner card w/ `+ New Challenge`, `Topic Libraries` section w/ `+ Topics`, search, status filter). |
| `0114–0116` | `03:46–03:50` | `CodeLoop` interactive workspace & feature overview (`Py`, `Js`, `Java`, `C`, `C++`, `SQL`, `HTML/CSS/JS`). |
| `0117–0120, 0124` | `03:52–03:58, 04:06` | `Classroom` (`All Classrooms | Mine` toggle, `+ Classroom` button, 3x2 card skeleton & empty state). |
| `0121–0123` | `04:00–04:04` | `Clay AI` conversational tutor (collapsible history sidebar, mascot starter prompts, bottom composer). |
| `0125–0134` | `04:08–04:26` | `Learning Path` (`My Paths`, `Analytics`, filter, `+ Path` -> Manual or AI), 8-item contextual builder (`PATH`: `Basic info`, `Overview`, `Structure & content`, `Settings`, `Publish`; `STUDENTS`: `Students`, `Reviews`, `Community`), `Basic info` (`Path Title`, `Description`, `Add Skills`, `Study duration`), `Overview` (`Page design` 5 presets & 6 `Colors` swatches). |
| `0135–0136` | `04:28–04:30` | `Analytics` (trial upgrade gate in recording — our implementation retains our richer PostgreSQL school analytics). |
| `0137–0140` | `04:32–04:38` | `Planners` (left rail mini-month grid, `Today` counters [`Events`, `Tasks due`, `Deadlines`, `NEXT UP`], `Calendars` filter list [`My events`, `My tasks`, `Assignments`, `Exams`, `Shared by me`] w/ counts; right calendar `< Today >`, `Month | Week | Day | Agenda`, `Search your planner`, `+ New v`). Also bottom sidebar `Need a hand?` helper widget. |
| `0141–0165` | `04:40–05:28` | Dark mode switch, Topbar `Notifications` popover (`All | Unread`), Topbar Profile menu (`Dashboard`, `Profile & Settings`, `Manage plan`, `Logout`), and `Profile & Settings` 7-section contextual hub (`Profile`, `Account`, `Sentinel`, `Certificates`, `Notifications`, `History`, `Purchases`). |

---

## 2. Full Navigation & Shell Hierarchy

### Left Sidebar (`~240px` desktop, collapsible drawer on mobile)
- **Top Brand Header**: Logo mark + tagline, active workspace pill (`Managing workspace <School>`).
- **Main**:
  - `Dashboard`
  - `Support` *(observed link; insufficient evidence of ticket UI)*
  - `Organization` (expandable group: `People`, `Billing`, `Coupons`, `Transactions`, `Refund Requests`, `Plans`, `Features`, `AI Credits`, `Video Streaming`, `Storage`, `Marketing`, `Audit Log`, `Settings`)
  - `Brand Studio` (expandable group: `Pages`, `Resources`, `Brand Kit`, `Domain`, `Enquiries`)
- **Learning Tools**:
  - `Question Bank`
  - `Drive`
  - `Courses`
  - `Exam Manager`
  - `Skill Test`
  - `CodeLoop`
  - `Classroom`
  - `Clay AI`
  - `Learning Path`
- **Management**:
  - `Analytics`
  - `Planners`
- **Bottom Widget**: Compact `Need a hand?` helper prompt (`frame 0137–0140`).

### Top Header Bar
- Sidebar collapse/menu toggle button + workspace pill (`Managing workspace <School>`).
- Right utility cluster:
  - Light / Dark theme toggle icon (`Sun` / `Moon`).
  - Storefront / Preview shortcut icon.
  - Notifications bell button opening popover with `All | Unread` tabs, list of items, and mark-read action.
  - Avatar badge (`OB` / user initials) opening Profile dropdown (`Dashboard`, `Profile & Settings`, `Manage plan`, `Logout`).

---

## 3. Module-by-Module Layouts, Workflows & Data Fields

### A. Dashboard (`0026–0038`)
- **Launch Checklist Card**: Horizontal or stacked progress items tracking school setup readiness (`Add institute logo`, `Create first course`, `Invite or add learners`, `Configure custom web address`).
- **Your Institute Quick Grid (6 tinted cards)**:
  - `Question Bank`, `Exam Manager`, `Courses`, `Classrooms`, `Learning Path`, `Skill Test` — each displaying live count + direct navigation link.
- **Activity & Audit Feed**:
  - `Recent institute activity` and `Audit log` summary rows showing actor, action badge, target, and relative/ISO timestamp.

### B. Organization (`0039–0059`)
- **People (`0040–0053`)**:
  - Header search + Role filter (`All`, `Students`, `Teachers`, `Administrators`).
  - `+ Add Users` split/dropdown button opening:
    - `Create New User` modal: Name, Email, Role (`Student`, `Teacher`, `Parent`, `Principal`), Class/Section, Password/Invite.
    - `Bulk Upload Users` CSV modal: CSV dropzone/paste area, `Download sample CSV`, row validation summary, and import commit.
- **Features (`0056–0059`)**:
  - Grouped toggle cards separating `AI Features`, `Assessments & Proctoring`, `Question Bank`, and `CodeLoop`, plus retention & self-signup controls.
- **Audit Log (`0039`)**:
  - Category filter dropdown (`All categories`, `Auth & Access`, `Assessments`, `Content & Drive`, `Organization & Branding`), search input, and tabular rows (`Actor`, `Role`, `Action`, `Target`, `Details`, `Timestamp`).

### C. Brand Studio (`0060–0070, 0166–0181`)
- **Brand Kit & Domain (`0069`)**: School name, short name, logo upload/preview, primary/accent/coral palette swatches, subdomain slug (`<school>.classory.app` / custom domain CNAME verification checklist).
- **Pages (`0060–0066, 0166–0181`)**: Theme-aware public school page template configuration & live preview. *(School tenant directory/portal avoids generic marketing landing pages per prior user directive.)*
- **Resources & Enquiries (`0067–0068, 0070`)**: Only skeleton loaders visible in recording; **Uncertain / Not Observable** field names from recording. Our school build uses existing `demo_leads` backed school enquiries table (`Name`, `Email`, `Phone`, `Plan/Interest`, `Notes`, `Status`).

### D. Question Bank (`0071, 0077–0086`)
- Toolbar search + Subject/Chapter/Difficulty/Type filters.
- 4-step `Create Question Bank` wizard: `1. Details` -> `2. Questions` -> `3. Tags` -> `4. Review`.

### E. Drive (`0072–0073, 0087–0090`)
- Scope switcher (`School Drive | My Drive`), Collections/Folders list, Storage Quota meter bar (used MB / total quota MB), `+ New` folder/upload actions, file list with download/share/rename/delete.

### F. Courses (`0074, 0091–0104`)
- Top tabs: `My Courses`, `Analytics` *(Refunds excluded as commerce billing is out of scope)* + `+ New course` button.
- **Course Analytics (`0092–0096`)**:
  - 5 KPI cards: `TOTAL COURSES`, `TOTAL ENROLLMENTS`, `AVG RATING`, `CERTIFICATES`, `PAID COURSES` *(or curriculum vs skill split in non-billing school mode)*.
  - 3 breakdown panels: `Course Status`, `Category / Free vs Paid`, `Visibility`.
  - 12-month `Course Creation Trend` horizontal bar chart.
- **Create / Edit Course Contextual Builder (`0097–0104`)**:
  - Nested left sub-sidebar:
    - `COURSE`: `Details`, `Curriculum`, `Assessments`, `Certificate`, `Engagement`
    - `SELLING` *(optional visibility/enrollment metadata)*: `Landing page`, `Pricing` *(enrollment visibility only; no checkout)*.
  - Multi-chapter editor: Title, Subject, Class, Category (`Curriculum` / `Skill Programme`), Visibility (`School` / `Public` / `Draft`), Language, Instructor, Chapters array (title, kind `video | pdf | notes`, duration, summary, content, checkpoint quiz), Publish switch.

### G. Exam Manager (`0075–0076, 0105–0111`)
- Top 4 KPI cards: `LIVE NOW`, `OPENING THIS WEEK`, `SUBMISSIONS`, `GRADES HELD`.
- Toolbar: search input, subject/status filters, sort control.
- 5-step `Create exam` builder (`Basics`, `Schedule & access`, `Sections & questions`, `Exam rules`, `Review & publish`):
  - Quick duration chips: `30`, `45`, `60`, `90`, `120`, `180` min.
  - Exam `Instructions` Markdown editor with `Raw | Split | Preview` mode toggle.

### H. Skill Test (`0112–0113`)
- 2x2 KPI grid: `TOTAL TOPICS`, `TOTAL LESSONS`, `ACTIVE TOPICS`, `SCHEDULED CHALLENGES`.
- Dark-contrast `Daily Challenge` feature card with `+ New Challenge` action / launch practice flow.
- `Topic Libraries` section with `+ Topics`, `Search topics...`, active/inactive filter, topic cards/rows (`Title`, `Subject`, `Class`, `Lessons Count`, `Active toggle`, `Scheduled Challenge Date`, `Edit/Delete`).
- *(Strictly zero Brain Games / arcade XP widgets per user directive.)*

### I. Learning Path (`0125–0134`)
- Header tabs: `My Paths | Analytics`, filter dropdown, `+ Path` creation entry.
- 8-item contextual builder sidebar:
  - `PATH`: `Basic info`, `Overview`, `Structure & content`, `Settings`, `Publish`
  - `STUDENTS`: `Students`, `Reviews`, `Community`
- **Basic info**: `Path Title`, `Description`, `Add Skills` tag chips input, `Study duration` (days/hours).
- **Overview**: Section visibility checklist, 5 `Page design` card styles (`Soft cards`, `Outlined`, `Solid`, `Minimal`, `Elevated`), 6 `Colors` swatches (`Teal`, `Emerald`, `Blue`, `Amber`, `Rose`, `Slate`).
- **Structure & content**: Select & order school courses into the path, plus Credential Title & Publish status.

### J. Planners (`0137–0140`)
- **Two-column desktop layout (stacks on mobile)**:
  - **Left Rail (`~280px`)**:
    - Mini interactive month calendar grid (click date to jump).
    - `Today` summary counters: `Events`, `Tasks due`, `Deadlines`, plus `NEXT UP` card.
    - `Calendars` filter checkboxes with counts: `My events`, `My tasks`, `Assignments`, `Exams`, `Shared by me / school`.
  - **Right Calendar Workspace**:
    - Header: `< Today >` navigator, `Month | Week | Day | Agenda` view switcher, `Search your planner` input, `+ New` modal (`Event` or `Task`, date, start/end time, description, optional `Share with school` toggle for staff).
    - Interactive day cells / agenda rows with completion checkbox for tasks and delete action for owned items.

### K. Profile & Settings (`0141–0165`)
- Contextual left sub-sidebar (`Profile`, `Account`, `Sentinel`, `Certificates`, `Notifications`, plus documented `History`/`Purchases` where non-commerce):
  - **Profile**: Banner cover header, initials avatar, role & school badge, summary KPI strip, editable `About Me` (`bio`), `Location`, `Designation`, `Department`, `Subjects Taught`.
  - **Account**: `Preferences` (`Email notifications`, `Push notifications`, `Display language`) and `Privacy` toggles (`Show profile in school directory`, `Share progress with teachers`, `Allow parent digest`).
  - **Sentinel**: Security score ring gauge (`0/3` to `3/3` based on verified email, password update/strength, active session hygiene), Change Password form (`Current password`, `New password`, `Confirm password`), `Sign out all devices` button.
  - **Certificates**: List of earned course completion certificates with date & printable view.
  - **Notifications**: Inbox synced with topbar notifications (`All | Unread`, mark read / mark all read).

---

## 4. Light vs. Dark Theme Rules
- Light theme: `#F5F7F6` canvas (`--surface-canvas`), `#FFFFFF` cards (`--surface-card`), `#E3E8E6` subtle borders (`--grey-border`), `#1C2530` primary ink (`--ink`).
- Dark theme (`@custom-variant dark (&:where(.dark, .dark *));`): `#0B1512` deep heritage canvas, `#111E1A` elevated card, `#1A2B26` subtle surface, `#EBF2F0` foreground ink, calibrated `#223630` borders, preserving tenant brand `--teal-ink` and high WCAG contrast across charts, forms, popovers, and tables.

---

## 5. Uncertain / Not Observable Areas (Requiring Additional Evidence if Ever Needed)
- `Brand Studio -> Resources` (`frame 0067`): Skeleton only; asset schema & publish model unknown.
- `Brand Studio -> Enquiries` (`frame 0070`): Skeleton only; exact column set inferred minimally from existing `demo_leads` table (`Contact`, `School`, `Email`, `Phone`, `Interest`, `Status`, `Created`).
- `Organization -> Billing, Coupons, Transactions, Plans (creator tiers), AI Credits, Video Streaming, Marketing` & `Main -> Support`: Either skipped quickly, trial-gated, or commerce-specific; marked `Not implemented / Out of school scope`.
- `Profile -> Purchases & History`: Commerce history out of scope for non-selling school portals; replaced safely with school `Certificates` & `Notifications` / `Activity`.
