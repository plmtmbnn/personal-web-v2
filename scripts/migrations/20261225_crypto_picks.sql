-- Dedicated Paper Trading Simulator & Journal table for 1x Spot Crypto Swing Explorer
-- Uses numeric(20, 8) to support fractional token quantities (e.g. 0.04250000 BTC) and sub-cent USD prices.

create table if not exists public.crypto_picks (
	id uuid primary key default gen_random_uuid(),
	symbol text not null,
	pair text not null,
	coin_name text not null,
	category text not null default 'Digital Asset',
	status text not null default 'active' check (status in ('active', 'closed')),
	playbook text not null default 'VCP Breakout',
	buy_price numeric(20, 8) not null check (buy_price > 0),
	quantity_units numeric(20, 8) not null check (quantity_units > 0),
	notional_usd numeric(18, 2) not null check (notional_usd >= 0),
	target_price numeric(20, 8),
	stop_loss numeric(20, 8),
	entry_date timestamptz not null default now(),
	high_watermark numeric(20, 8) not null check (high_watermark > 0),
	low_watermark numeric(20, 8) not null check (low_watermark > 0),
	high_watermark_date timestamptz,
	low_watermark_date timestamptz,
	exit_price numeric(20, 8),
	exit_date timestamptz,
	exit_reason text,
	realized_pnl_usd numeric(18, 2),
	realized_pnl_pct numeric(10, 4),
	peak_gain_pct numeric(10, 4),
	max_drawdown_pct numeric(10, 4),
	holding_days integer,
	decision_snapshot jsonb,
	notes text,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create index if not exists idx_crypto_picks_status_entry
	on public.crypto_picks (status, entry_date desc);

create index if not exists idx_crypto_picks_symbol
	on public.crypto_picks (symbol);
