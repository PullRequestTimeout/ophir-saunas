-- Signed rental agreements (rentals) and liability waivers (drop-ins, one per person in the party).
-- Purely additive: creates one new table and touches no existing rows. The signing link reuses each booking's
-- existing manage_token, so bookings made before this migration can be signed too.

create type waiver_document as enum ('rental_agreement', 'liability_waiver');

create table waiver_signatures (
	id uuid primary key default gen_random_uuid(),
	-- restrict, not cascade: a signed agreement is a legal record and must outlive any attempt to delete its booking
	rental_id uuid references rentals (id) on delete restrict,
	drop_in_booking_id uuid references drop_in_bookings (id) on delete restrict,
	document waiver_document not null,
	document_version text not null,
	-- The exact wording the signer saw and accepted, so later edits to the agreement never change what was signed
	document_text text not null,
	signer_name text not null check (length(trim(signer_name)) > 0),
	date_of_birth date,
	delivery_location text,
	ip_address text not null default '',
	user_agent text not null default '',
	signed_at timestamptz not null default now(),
	check (num_nonnulls(rental_id, drop_in_booking_id) = 1),
	check ((document = 'rental_agreement') = (rental_id is not null))
);

create index waiver_signatures_rental_idx on waiver_signatures (rental_id);
create index waiver_signatures_drop_in_idx on waiver_signatures (drop_in_booking_id);
-- A rental needs exactly one signed agreement
create unique index waiver_signatures_one_per_rental on waiver_signatures (rental_id) where rental_id is not null;

alter table waiver_signatures enable row level security;

-- Append-only for the server: signatures can be read and added, never edited or removed.
grant select, insert on waiver_signatures to service_role;
grant usage on type waiver_document to service_role;
