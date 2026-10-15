/// Organiser payout figures from GET /api/v1/organizer/payouts/summary.
class PayoutTotals {
  PayoutTotals(List<Map<String, dynamic>> totals) {
    for (final t in totals) {
      final v = t['amount'];
      final a = v is num ? v.toDouble() : double.tryParse('$v') ?? 0;
      switch ('${t['status']}') {
        case 'paid':
          paid += a;
        case 'approved' || 'batched':
          onTheWay += a;
        case 'pending':
          scheduled += a;
        case 'held':
          held += a;
      }
    }
  }

  double paid = 0;
  double onTheWay = 0;
  double scheduled = 0;
  double held = 0;
}

const payoutStatusLabels = {
  'pending': 'Scheduled',
  'approved': 'Approved',
  'held': 'On hold',
  'batched': 'Being paid',
  'paid': 'Paid',
};

const bankStatusNotes = {
  'missing': 'Add your bank details so we can pay you.',
  'pending_check': 'We check new bank details against your bank confirmation letter before the first payout.',
  'verified': 'Verified. Payouts go to this account.',
  'rejected':
      "We couldn't verify these details. Please fix them and save again.",
};

String bankTitle(String b) => switch (b) {
  'fnb' => 'FNB',
  'absa' => 'Absa',
  'tymebank' => 'TymeBank',
  _ =>
    b
        .split(' ')
        .map((w) => w.isEmpty ? w : '${w[0].toUpperCase()}${w.substring(1)}')
        .join(' '),
};

/// Quick on-device check before sending; the API re-checks everything.
String? bankFormProblem({
  required String bank,
  required String account,
  required String holder,
  String branch = '',
}) {
  if (bank.isEmpty) return 'Choose your bank';
  final acc = account.replaceAll(RegExp(r'[\s-]'), '');
  if (!RegExp(r'^\d{7,16}$').hasMatch(acc)) {
    return 'Account numbers are 7 to 16 digits';
  }
  final br = branch.replaceAll(RegExp(r'[\s-]'), '');
  if (br.isNotEmpty && !RegExp(r'^\d{6}$').hasMatch(br)) {
    return 'Branch codes are 6 digits';
  }
  if (holder.trim().length < 2) {
    return "Enter the account holder's name as the bank has it";
  }
  return null;
}
