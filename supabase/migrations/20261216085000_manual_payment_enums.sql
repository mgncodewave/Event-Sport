-- Lot E1, phase E2 (1/2): the values of the manual Mobile Money mode. In a file of their own, because a new enum value
-- cannot be used in the transaction that adds it (the next migration uses them in constraints).
alter type public.payment_mode add value if not exists 'manual';
alter type public.payment_status add value if not exists 'awaiting_payment';
alter type public.payment_status add value if not exists 'declared';
alter type public.payment_status add value if not exists 'needs_info';
alter type public.payment_status add value if not exists 'rejected';
