CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone VARCHAR(15) UNIQUE NOT NULL,
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  email VARCHAR(255),
  province VARCHAR(50),
  role VARCHAR(20) NOT NULL DEFAULT 'buyer',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_users_phone ON users(phone);

CREATE TABLE otp_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone VARCHAR(15) NOT NULL,
  otp_hash VARCHAR(255) NOT NULL,
  attempts INTEGER DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_otp_phone ON otp_records(phone, created_at DESC);

CREATE TABLE refresh_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(255) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE organizers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) UNIQUE NOT NULL,
  business_name VARCHAR(255) NOT NULL,
  business_type VARCHAR(20) NOT NULL,
  cipc_number VARCHAR(50),
  bank_name VARCHAR(100) NOT NULL,
  bank_account_last4 VARCHAR(4) NOT NULL,
  bank_account_holder VARCHAR(255) NOT NULL,
  bank_branch_code VARCHAR(20),
  contact_email VARCHAR(255) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending_review',
  rejection_reason TEXT,
  approved_at TIMESTAMPTZ,
  payout_preference VARCHAR(20) DEFAULT 'fast_24h',
  total_events INTEGER DEFAULT 0,
  total_revenue DECIMAL(12,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_organizers_status ON organizers(status);

CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID REFERENCES organizers(id) NOT NULL,
  title VARCHAR(100) NOT NULL,
  slug VARCHAR(150) UNIQUE NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(50) NOT NULL,
  banner_image_url VARCHAR(700),
  start_date_time TIMESTAMPTZ NOT NULL,
  end_date_time TIMESTAMPTZ NOT NULL,
  venue_name VARCHAR(255) NOT NULL,
  venue_address TEXT NOT NULL,
  city VARCHAR(100) NOT NULL,
  lat DECIMAL(9,6),
  lng DECIMAL(9,6),
  age_restriction VARCHAR(10) DEFAULT 'none',
  status VARCHAR(20) DEFAULT 'draft',
  total_capacity INTEGER NOT NULL DEFAULT 0,
  fee_absorbed BOOLEAN DEFAULT false,
  refund_policy TEXT DEFAULT 'Full refund up to 48 hours before doors. Within 48 hours, credit only.',
  is_sold_out BOOLEAN DEFAULT false,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_events_status_date ON events(status, start_date_time);
CREATE INDEX idx_events_organizer ON events(organizer_id);
CREATE INDEX idx_events_city ON events(city, status);

CREATE TABLE ticket_types (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID REFERENCES events(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  price DECIMAL(10,2) NOT NULL CHECK (price >= 0),
  quantity_total INTEGER NOT NULL CHECK (quantity_total > 0),
  quantity_available INTEGER NOT NULL,
  quantity_held INTEGER DEFAULT 0,
  quantity_sold INTEGER DEFAULT 0,
  sale_start TIMESTAMPTZ,
  sale_end TIMESTAMPTZ,
  description TEXT,
  max_per_order INTEGER DEFAULT 10,
  sort_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_ticket_types_event ON ticket_types(event_id, is_active);

CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) NOT NULL,
  event_id UUID REFERENCES events(id) NOT NULL,
  group_booking_id UUID,
  status VARCHAR(30) DEFAULT 'held' NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL,
  platform_fee DECIMAL(10,2) NOT NULL,
  total DECIMAL(10,2) NOT NULL,
  payment_method VARCHAR(30),
  payment_provider_ref VARCHAR(255),
  payment_completed_at TIMESTAMPTZ,
  hold_expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_orders_user ON orders(user_id);
CREATE INDEX idx_orders_event ON orders(event_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_hold ON orders(hold_expires_at) WHERE status = 'held';

CREATE TABLE order_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  ticket_type_id UUID REFERENCES ticket_types(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price DECIMAL(10,2) NOT NULL,
  total_price DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE tickets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID REFERENCES orders(id),
  order_item_id UUID REFERENCES order_items(id),
  ticket_type_id UUID REFERENCES ticket_types(id),
  event_id UUID REFERENCES events(id),
  user_id UUID REFERENCES users(id),
  booking_reference VARCHAR(12) UNIQUE NOT NULL,
  status VARCHAR(20) DEFAULT 'valid' NOT NULL,
  qr_seed VARCHAR(64) NOT NULL,
  scan_count INTEGER DEFAULT 0,
  last_scanned_at TIMESTAMPTZ,
  last_scanned_gate VARCHAR(100),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_tickets_user ON tickets(user_id);
CREATE INDEX idx_tickets_event ON tickets(event_id);
CREATE INDEX idx_tickets_ref ON tickets(booking_reference);
CREATE INDEX idx_tickets_event_status ON tickets(event_id, status);

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID REFERENCES orders(id) NOT NULL,
  provider VARCHAR(30) NOT NULL,
  provider_ref VARCHAR(255),
  amount DECIMAL(10,2) NOT NULL,
  currency VARCHAR(3) DEFAULT 'ZAR',
  status VARCHAR(20) DEFAULT 'initiated',
  failure_reason TEXT,
  webhook_payload JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_payments_order ON payments(order_id);

CREATE TABLE scan_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_id UUID REFERENCES tickets(id),
  staff_id UUID,
  event_id UUID REFERENCES events(id),
  gate VARCHAR(100),
  scan_method VARCHAR(20) NOT NULL DEFAULT 'qr',
  result VARCHAR(20) NOT NULL,
  invalid_reason VARCHAR(255),
  device_id VARCHAR(255),
  scanned_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_scan_logs_event ON scan_logs(event_id, scanned_at DESC);
CREATE INDEX idx_scan_logs_ticket ON scan_logs(ticket_id);

CREATE TABLE staff (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID REFERENCES organizers(id),
  event_id UUID REFERENCES events(id),
  user_id UUID REFERENCES users(id),
  phone VARCHAR(15) NOT NULL,
  pin_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) DEFAULT 'scanner',
  gate VARCHAR(100),
  valid_from TIMESTAMPTZ,
  valid_until TIMESTAMPTZ,
  is_active BOOLEAN DEFAULT true,
  scan_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_staff_event ON staff(event_id, is_active);
CREATE INDEX idx_staff_phone ON staff(phone);

CREATE TABLE group_bookings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  leader_user_id UUID REFERENCES users(id),
  event_id UUID REFERENCES events(id),
  ticket_type_id UUID REFERENCES ticket_types(id),
  total_tickets INTEGER NOT NULL,
  status VARCHAR(20) DEFAULT 'open',
  payment_deadline TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE group_booking_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_booking_id UUID REFERENCES group_bookings(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id),
  invited_phone VARCHAR(15) NOT NULL,
  ticket_id UUID REFERENCES tickets(id),
  order_id UUID REFERENCES orders(id),
  status VARCHAR(20) DEFAULT 'invited',
  payment_window_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE waitlist (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id),
  ticket_type_id UUID REFERENCES ticket_types(id),
  event_id UUID REFERENCES events(id),
  position INTEGER NOT NULL,
  status VARCHAR(20) DEFAULT 'waiting',
  notified_at TIMESTAMPTZ,
  flash_window_expires TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_waitlist_type ON waitlist(ticket_type_id, status, position);

CREATE TABLE refunds (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID REFERENCES orders(id) NOT NULL,
  ticket_id UUID REFERENCES tickets(id),
  requested_by UUID REFERENCES users(id),
  reason TEXT,
  status VARCHAR(20) DEFAULT 'pending',
  amount DECIMAL(10,2) NOT NULL,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE payouts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID REFERENCES organizers(id) NOT NULL,
  event_id UUID REFERENCES events(id),
  amount DECIMAL(12,2) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending',
  scheduled_for TIMESTAMPTZ NOT NULL,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE notification_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id),
  channel VARCHAR(20) NOT NULL,
  template VARCHAR(100) NOT NULL,
  recipient VARCHAR(255) NOT NULL,
  body TEXT,
  status VARCHAR(20) DEFAULT 'sent',
  sent_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notif_user ON notification_logs(user_id, sent_at DESC);

CREATE TABLE audit_trail (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id UUID,
  detail JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
