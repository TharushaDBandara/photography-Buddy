# Photography Buddy

Modern, dark-mode-first client management and quoting system for photographers and creatives.

## Tech Stack
- Next.js (App Router) + React + Tailwind CSS
- Shadcn-style UI components + Lucide icons
- React Hook Form + Zod validation
- Supabase (PostgreSQL/Auth/Storage-ready wiring)
- `@react-pdf/renderer` for crisp Quote/Invoice PDF export

## Step-by-step project folder structure

```text
/app
  layout.tsx                # app shell metadata + dark mode layout
  page.tsx                  # dashboard tabs: Calculator, Shoots, Clients, Invoices, Settings
  globals.css               # dark theme styles
/components/ui
  badge.tsx                 # status and info tags
  button.tsx                # shadcn-style button variants
  card.tsx                  # content containers
  input.tsx                 # text/number/date input
  select.tsx                # dropdown selector
  textarea.tsx              # multiline input
/lib
  supabase.ts               # Supabase client bootstrap
  utils.ts                  # className helper (cn)
/supabase
  schema.sql                # SQL schema for clients, shoots, invoices, line_items
```

## Core flow implemented
1. Build quote in **Calculator** with required and custom expense rows.
2. Apply margin via **percentage presets (20/30/40/50)** or **fixed amount**.
3. Choose currency (LKR, USD, EUR, GBP, AED, INR, CAD, AUD).
4. Save Quote/Invoice linked to selected client and shoot.
5. Export branded PDF and quick-copy text summary.
6. Manage clients, shoots, statuses, and invoice history from dashboard tabs.

## Database schema design
SQL is in `/supabase/schema.sql` and includes:
- `clients`: contact and company profile data
- `shoots`: project-level records linked to clients
- `invoices`: quote/invoice headers, totals, branding, status
- `line_items`: itemized cost rows linked to invoices

### Status fields
- Shoot status: `Inquiry`, `Booked`, `Completed`, `Invoiced`, `Paid`
- Quote/Invoice status: `Draft`, `Sent`, `Accepted`, `Paid`, `Cancelled`

## Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy env file and configure Supabase:
   ```bash
   cp .env.example .env.local
   ```
3. Run `/supabase/schema.sql` in Supabase SQL editor.
4. Start app:
   ```bash
   npm run dev
   ```

## Validation
- Lint: `npm run lint`
- Build: `npm run build`
