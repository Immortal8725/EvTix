-- Rotating (VULA3) QR codes and named transfers.
ALTER TABLE tickets ADD COLUMN rotating_qr BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE ticket_transfers ADD COLUMN to_phone VARCHAR(20);
