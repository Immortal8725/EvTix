import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_af.dart';
import 'app_localizations_en.dart';
import 'app_localizations_st.dart';
import 'app_localizations_xh.dart';
import 'app_localizations_zu.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'gen/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('af'),
    Locale('en'),
    Locale('st'),
    Locale('xh'),
    Locale('zu'),
  ];

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Language'**
  String get langLabel;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Translation is a draft. Tell us if something reads wrong.'**
  String get langDraft;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Search amapiano, Pretoria, TUT…'**
  String get browseSearch;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Clear filters'**
  String get browseClear;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Tonight'**
  String get browseTonight;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'This weekend'**
  String get browseWeekend;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Waitlist'**
  String get eventWaitlist;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Directions'**
  String get eventDirections;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Checkout'**
  String get checkoutTitle;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Hold expires. After that these tickets go back on sale.'**
  String get checkoutHoldNote;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Apply promo'**
  String get checkoutApplyPromo;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'These tickets are free. Claiming them does not take a payment.'**
  String get checkoutFreeBody;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Claim tickets'**
  String get checkoutClaim;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Ticket'**
  String get ticketTitle;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Refresh code'**
  String get ticketRefresh;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get ticketCancel;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Send'**
  String get ticketSend;

  /// Buyer flow
  ///
  /// In en, this message translates to:
  /// **'Account'**
  String get accountTitle;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['af', 'en', 'st', 'xh', 'zu'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'af':
      return AppLocalizationsAf();
    case 'en':
      return AppLocalizationsEn();
    case 'st':
      return AppLocalizationsSt();
    case 'xh':
      return AppLocalizationsXh();
    case 'zu':
      return AppLocalizationsZu();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
