create extension if not exists "pgcrypto";

create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  company text,
  email text,
  phone text,
  social_handle text,
  address text,
  created_at timestamptz not null default now()
);

create table if not exists shoots (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references clients(id) on delete set null,
  shoot_name text not null,
  shoot_date date,
  location text,
  status text not null default 'Inquiry' check (status in ('Inquiry','Booked','Completed','Invoiced','Paid')),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists invoices (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references clients(id) on delete set null,
  shoot_id uuid references shoots(id) on delete set null,
  document_type text not null check (document_type in ('Quote','Invoice')),
  status text not null default 'Draft' check (status in ('Draft','Sent','Accepted','Paid','Cancelled')),
  currency text not null,
  base_cost numeric(12,2) not null,
  profit_amount numeric(12,2) not null,
  total_amount numeric(12,2) not null,
  margin_mode text not null check (margin_mode in ('percentage','fixed')),
  margin_value numeric(12,2) not null,
  business_name text,
  business_contact text,
  payment_terms text,
  bank_details text,
  logo_url text,
  created_at timestamptz not null default now()
);

create table if not exists line_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id) on delete cascade,
  item_name text not null,
  amount numeric(12,2) not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_shoots_client on shoots(client_id);
create index if not exists idx_invoices_client on invoices(client_id);
create index if not exists idx_invoices_shoot on invoices(shoot_id);
create index if not exists idx_line_items_invoice on line_items(invoice_id);
