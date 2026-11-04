// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get langLabel => 'Language';

  @override
  String get langDraft =>
      'Translation is a draft. Tell us if something reads wrong.';

  @override
  String get browseSearch => 'Search amapiano, Pretoria, TUT…';

  @override
  String get browseClear => 'Clear filters';

  @override
  String get browseTonight => 'Tonight';

  @override
  String get browseWeekend => 'This weekend';

  @override
  String get eventWaitlist => 'Waitlist';

  @override
  String get eventDirections => 'Directions';

  @override
  String get checkoutTitle => 'Checkout';

  @override
  String get checkoutHoldNote =>
      'Hold expires. After that these tickets go back on sale.';

  @override
  String get checkoutApplyPromo => 'Apply promo';

  @override
  String get checkoutFreeBody =>
      'These tickets are free. Claiming them does not take a payment.';

  @override
  String get checkoutClaim => 'Claim tickets';

  @override
  String get ticketTitle => 'Ticket';

  @override
  String get ticketRefresh => 'Refresh code';

  @override
  String get ticketCancel => 'Cancel';

  @override
  String get ticketSend => 'Send';

  @override
  String get accountTitle => 'Account';
}
