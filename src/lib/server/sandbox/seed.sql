-- Sample bookings for the sandbox, dated around today. Prices and settings come from the migrations.
-- Everyone here is made up: example.com addresses and 555-01xx phone numbers.

insert into drop_in_days (date, location, notes, sessions) values
	(local_today() - 9, 'Gyro Park, Trail', '', '{17-19,19-21}'),
	(local_today() + 3, 'Gyro Park, Trail', 'Park by the river and look for the smoke.', '{17-19,19-21}'),
	(local_today() + 10, 'Red Mountain base, Rossland', '', '{13-15,15-17,17-19}');

do $$
declare
	v_rental rentals;
	v_booking drop_in_bookings;
	v_day uuid;
begin
	-- A finished rental, with its agreement signed
	v_rental := create_rental(
		(select id from packages where nights = 3), local_today() - 16, '18:00', (select id from delivery_zones where name = 'Rossland'),
		'12 Sample Street, Rossland', '[]', 'Priya Example', 'priya@example.com', '250 555 0110', '', true);
	insert into waiver_signatures (rental_id, document, document_version, document_text, signer_name, date_of_birth, delivery_location)
	values (v_rental.id, 'rental_agreement', 'sample', 'Sample signature. Sign a booking yourself to see the full wording.', 'Priya Example', '1988-04-12', v_rental.address);

	-- A new request waiting for approval
	v_rental := create_rental(
		(select id from packages where nights = 2), local_today() + 5, '18:30', (select id from delivery_zones where name = 'Warfield'),
		'34 Sample Avenue, Warfield',
		(select jsonb_build_array(jsonb_build_object('id', id, 'quantity', 1)) from add_ons where name = '6 Hour Burn Wood Bundle'),
		'Marcus Example', 'marcus@example.com', '250 555 0111', 'The driveway is steep. Is that okay?', true);
	update rentals set status = 'pending', source = 'website' where id = v_rental.id;

	-- A confirmed rental that hasn't been signed yet
	perform create_rental(
		(select id from packages where nights = 4), local_today() + 13, '19:00', (select id from delivery_zones where name = 'Trail'),
		'56 Sample Road, Trail',
		(select jsonb_build_array(jsonb_build_object('id', id, 'quantity', 1)) from add_ons where name = 'Cold Plunge Pool Rental'),
		'Jo Example', 'jo@example.com', '250 555 0112', '', true);

	-- A cancelled rental
	v_rental := create_rental(
		(select id from packages where nights = 1), local_today() + 20, '18:00', (select id from delivery_zones where name = 'Rossland'),
		'78 Sample Lane, Rossland', '[]', 'Sam Example', 'sam@example.com', '250 555 0113', '', true);
	update rentals set status = 'cancelled' where id = v_rental.id;

	-- Drop-ins: a confirmed group where one of three has signed, and a request
	select id into v_day from drop_in_days where date = local_today() + 3;
	v_booking := create_drop_in_booking(v_day, '17-19', 3, 'Alex Example', 'alex@example.com', '250 555 0114', '', true);
	insert into waiver_signatures (drop_in_booking_id, document, document_version, document_text, signer_name)
	values (v_booking.id, 'liability_waiver', 'sample', 'Sample signature. Sign a booking yourself to see the full wording.', 'Alex Example');

	v_booking := create_drop_in_booking(v_day, '19-21', 2, 'Robin Example', 'robin@example.com', '250 555 0115', 'First time in a sauna!', true);
	update drop_in_bookings set status = 'pending', source = 'website' where id = v_booking.id;

	-- A past drop-in
	select id into v_day from drop_in_days where date = local_today() - 9;
	perform create_drop_in_booking(v_day, '17-19', 2, 'Casey Example', 'casey@example.com', '250 555 0116', '', true);
end;
$$;

insert into time_off (start_date, end_date, banner_message) values
	(local_today() + 45, local_today() + 50, 'We''re away for a few days and back soon.');
