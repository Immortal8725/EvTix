enum PayNext { unconfigured, pendingStk, external, pending }

class Rail {
  const Rail(this.id, this.label, this.note);
  final String id;
  final String label;
  final String note;
}

const railCatalog = <String, Rail>{
  'capitec': Rail('capitec', 'Capitec Pay', 'Approve in your Capitec app. No card needed.'),
  'payshap': Rail('payshap', 'PayShap', 'Instant from your bank app with your cellphone number'),
  'eft': Rail('eft', 'Instant EFT (Ozow)', 'Pay from your bank app through Ozow. Any SA bank.'),
  'card': Rail('card', 'Card', 'Visa / Mastercard'),
  'snapscan': Rail('snapscan', 'SnapScan', 'Scan to pay · Peach'),
  'voucher': Rail('voucher', '1Voucher', 'Shoprite / Checkers / usave · Peach'),
  'payfast': Rail('payfast', 'PayFast', 'Card, Instant EFT, SnapScan and more on PayFast'),
  'cash': Rail('cash', 'Cash at a shop', 'Get a reference and pay cash at a till within 48 hours'),
  'bnpl': Rail('bnpl', 'Pay later', 'Split into 4 interest-free payments (orders of R300+)'),
};

/// Azantix sells in South Africa only, so every order gets the rand rails.
List<String> railsForCountry(String? country) => const ['capitec', 'payshap', 'eft', 'card', 'snapscan', 'voucher'];

List<Rail> railsForOrder({required String country, List<String>? rails}) {
  final ids = (rails != null && rails.isNotEmpty) ? rails : railsForCountry(country);
  return [for (final id in ids) if (railCatalog.containsKey(id)) railCatalog[id]!];
}

String payHeading(String? country) => 'Pay in rand';

class PayResult {
  const PayResult({
    required this.configured,
    required this.paid,
    required this.message,
    required this.status,
    this.checkoutUrl,
    this.stkPush = false,
  });

  final bool configured;
  final bool paid;
  final String message;
  final String status;
  final String? checkoutUrl;
  final bool stkPush;

  factory PayResult.fromJson(Map<String, dynamic> json) {
    return PayResult(
      configured: json['configured'] == true,
      paid: json['paid'] == true,
      message: json['message']?.toString() ?? '',
      status: json['status']?.toString() ?? '',
      checkoutUrl: json['checkoutUrl']?.toString(),
      stkPush: json['stkPush'] == true,
    );
  }
}

/// Decide which waiting screen to show. A pay response never settles the order.
PayNext interpretPay(PayResult result) {
  final url = result.checkoutUrl ?? '';
  final message = result.message.toLowerCase();
  if (!result.configured || url.contains('unconfigured=1') || message.contains('not configured')) {
    return PayNext.unconfigured;
  }
  if (result.stkPush || url.contains('pending=1')) return PayNext.pendingStk;
  if (url.startsWith('http://') || url.startsWith('https://')) return PayNext.external;
  return PayNext.pending;
}

class PayArgs {
  const PayArgs({required this.orderId, required this.next, this.methodLabel = 'Payment'});

  final String orderId;
  final PayNext next;
  final String methodLabel;
}
