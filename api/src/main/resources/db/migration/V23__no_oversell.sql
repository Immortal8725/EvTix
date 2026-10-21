-- Belt and braces against overselling: the database itself refuses negative stock.
ALTER TABLE ticket_types ADD CONSTRAINT ticket_types_qty_not_negative CHECK (quantity_available >= 0) NOT VALID;
