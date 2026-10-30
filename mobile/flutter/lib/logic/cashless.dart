/// Cashless wallet helpers for the buyer app (pure, testable). Mirrors CashlessRules on the server.
library;

String cashlessWalletPath(String eventId) => '/api/v1/events/$eventId/cashless';
String cashlessWristbandPath(String eventId) => '/api/v1/events/$eventId/cashless/wristband';
String cashlessRefundPath(String eventId) => '/api/v1/events/$eventId/cashless/refund';

/// "R125.50" from cents.
String randCents(num cents) => 'R${(cents / 100).toStringAsFixed(2)}';

int balanceCents(Map<String, dynamic> wallet) => (wallet['balanceCents'] as num?)?.toInt() ?? 0;

/// Top-up amount checks before payment: R10 to R2 000 a time, R5 000 per wallet.
String? topupProblem(int cents, int balance) {
  if (cents < 1000) return 'Top up at least R10';
  if (cents > 200000) return 'Top up at most R2 000 at a time';
  if (balance + cents > 500000) return 'A wallet can hold at most R5 000';
  return null;
}

/// Plain words for the wallet status.
String walletStatusLabel(String? status) => switch (status) {
      'active' => 'Ready to use at the bars',
      'frozen' => 'Paused. Speak to the event help desk.',
      'closed' => 'Closed. Any unused money was refunded.',
      _ => 'Not set up yet',
    };
