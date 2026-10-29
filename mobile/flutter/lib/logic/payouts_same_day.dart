/// Same-day payout maths, mirrored from the API's SameDayRules. The server re-checks every request.
const instantPct = 1.5;
const instantMinFee = 5.0;
const minPayout = 50.0;

double _cents(double v) => (v * 100).roundToDouble() / 100;

double payoutAvailable(double owed, double reservePct) => owed <= 0 ? 0 : (owed * (100 - reservePct)).floorToDouble() / 100;

double payoutFee(String speed, double amount) {
  if (speed != 'instant') return 0;
  final f = amount * instantPct / 100;
  return _cents(f < instantMinFee ? instantMinFee : f);
}

/// Null when the request is fine, otherwise a short reason.
String? payoutProblem({required String speed, required double amount, required double available, required bool bankVerified}) {
  if (!bankVerified) return 'Verify your bank details first';
  if (amount < minPayout) return 'The minimum is R50';
  if (amount > available) return "That's more than you can take out right now";
  return null;
}
