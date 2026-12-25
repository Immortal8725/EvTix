import 'screens/delete_data_screen.dart';
import 'screens/terms_screen.dart';

import 'package:flutter/material.dart';

import 'api/evtix_api.dart';
import 'location/geo_fix.dart';
import 'logic/links.dart';
import 'logic/attendance.dart';
import 'screens/checkin_screen.dart';
import 'screens/lost_phone_screen.dart';
import 'screens/nearby_alerts_screen.dart';
import 'screens/student_profile_screen.dart';
import 'logic/pay.dart';
import 'routes.dart';
import 'screens/campus_portal_screen.dart';
import 'scope.dart';
import 'screens/account_screen.dart';
import 'screens/applications_screen.dart';
import 'screens/browse_screen.dart';
import 'screens/campus_screen.dart';
import 'screens/checkout_screen.dart';
import 'screens/event_screen.dart';
import 'screens/following_screen.dart';
import 'screens/market_screen.dart';
import 'screens/nearby_screen.dart';
import 'screens/order_screen.dart';
import 'screens/pay_screen.dart';
import 'screens/privacy_screen.dart';
import 'screens/sign_in_screen.dart';
import 'screens/auth/role_picker_screen.dart';
import 'screens/split_screen.dart';
import 'screens/stokvels_screen.dart';
import 'screens/ticket_screen.dart';
import 'screens/stories_screen.dart';
import 'screens/tickets_screen.dart';
import 'session/session.dart';
import 'logic/staff_mode.dart';
import 'screens/staff/staff_shell.dart';
import 'theme/brand.dart';
import 'theme/theme_mode.dart';
import 'l10n/lang.dart';

class EvtixApp extends StatelessWidget {
  const EvtixApp({
    super.key,
    required this.api,
    required this.session,
    required this.readLocation,
    required this.openUrl,
    this.theme,
    this.lang,
    this.messengerKey,
  });

  /// Lets background helpers (nearby alerts) show a snackbar. Optional; tests leave it out.
  final GlobalKey<ScaffoldMessengerState>? messengerKey;

  /// Buyer language. Defaults to English when not given (tests).
  final LangController? lang;

  final EvtixApi api;
  final Session session;
  final LocationReader readLocation;
  final UrlOpener openUrl;

  /// System / Light / Dark choice. Defaults to dark when not given (tests).
  final ThemeController? theme;

  @override
  Widget build(BuildContext context) {
    final controller = theme ?? ThemeController(ThemeMode.dark);
    return LangScope(
      controller: lang ?? LangController(),
      child: EvtixScope(
        api: api,
        session: session,
        readLocation: readLocation,
        openUrl: openUrl,
        child: ThemeScope(
          controller: controller,
          child: ValueListenableBuilder<ThemeMode>(
            valueListenable: controller,
            builder: (context, mode, _) {
              final platform = MediaQuery.platformBrightnessOf(context);
              final brightness = switch (mode) {
                ThemeMode.light => Brightness.light,
                ThemeMode.dark => Brightness.dark,
                ThemeMode.system => platform,
              };
              // Brand colours are read at build time, so a brightness change
              // rebuilds the app from the top (keyed) with the new palette.
              final data = evtixTheme(brightness);
              return MaterialApp(
                key: ValueKey(brightness),
                title: 'Azantix',
                scaffoldMessengerKey: messengerKey,
                debugShowCheckedModeBanner: false,
                theme: data,
                home: const HomeShell(),
                onGenerateRoute: evtixRoute,
              );
            },
          ),
        ),
      ),
    );
  }
}

Route<dynamic> evtixRoute(RouteSettings settings) {
  final checkIn = parseCheckInLink(settings.name ?? '');
  if (checkIn != null) {
    return MaterialPageRoute<void>(
      settings: settings,
      builder: (_) => CheckInScreen(link: checkIn),
    );
  }
  final link = parseAppLink(settings.name ?? '');
  if (link?.kind == 'split') {
    return MaterialPageRoute<void>(settings: settings, builder: (_) => SplitScreen(groupId: link!.id));
  }
  if (link?.kind == 'event') {
    return MaterialPageRoute<void>(
      settings: settings,
      builder: (_) => EventScreen(slug: link!.id),
    );
  }
  final page = switch (settings.name) {
    Routes.signIn => const SignInScreen(),
    Routes.privacy => const PrivacyScreen(),
    Routes.terms => const TermsScreen(),
    Routes.deleteData => const DeleteDataScreen(),
    Routes.account => const AccountScreen(),
    Routes.event => EventScreen(slug: settings.arguments! as String),
    Routes.checkout => CheckoutScreen(orderId: settings.arguments! as String),
    Routes.pay => _pay(settings.arguments! as PayArgs),
    Routes.order => OrderScreen(orderId: settings.arguments! as String),
    Routes.ticket => TicketScreen(ticketId: settings.arguments! as String),
    Routes.stokvels => const StokvelsScreen(),
    Routes.roles => const RolePickerScreen(),
    Routes.applications => const ApplicationsScreen(),
    Routes.societies => const SocietiesScreen(),
    Routes.checkIn => const CheckInScreen(),
    Routes.studentProfile => const StudentProfileScreen(),
    Routes.lostPhone => const LostPhoneScreen(),
    Routes.nearbyAlerts => const NearbyAlertsScreen(),
    _ => const HomeShell(),
  };
  return MaterialPageRoute<void>(settings: settings, builder: (_) => page);
}

Widget _pay(PayArgs args) {
  return PayScreen(
    orderId: args.orderId,
    next: args.next,
    methodLabel: args.methodLabel,
  );
}

class HomeShell extends StatelessWidget {
  const HomeShell({super.key});

  @override
  Widget build(BuildContext context) {
    final session = EvtixScope.of(context).session;
    return ListenableBuilder(
      listenable: session,
      builder: (context, _) {
        // Not const: a const child would be skipped on rebuild, leaving a
        // freshly signed-in staff member on the buyer home until something
        // else rebuilt it. Passing the token and role forces the switch.
        return _ShellBody(token: session.token, role: session.user?.role);
      },
    );
  }
}

class _ShellBody extends StatefulWidget {
  const _ShellBody({this.token, this.role});

  final String? token;
  final String? role;

  @override
  State<_ShellBody> createState() => _ShellBodyState();
}

class _ShellBodyState extends State<_ShellBody> {
  var _index = 0;
  var _buyerView = false;
  String? _userId; // the signed-in token: changes only on sign-in or sign-out
  var _checked = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_checked) {
      _checked = true;
      _syncRole();
    }
  }

  /// The stored profile can be older than the account's role (for example a
  /// buyer promoted to admin). Ask the server once at start-up; if the role
  /// changed, the saved token still carries the old role, so sign in again.
  Future<void> _syncRole() async {
    final scope = EvtixScope.of(context);
    final session = scope.session;
    final before = session.user;
    if (!session.signedIn || before == null) return;
    try {
      final me = await scope.api.me();
      if (!mounted) return;
      if (me.role != before.role) {
        await session.signOut();
        if (mounted) {
          ScaffoldMessenger.maybeOf(context)?.showSnackBar(
            const SnackBar(
              content: Text(
                'Your account role changed. Sign in again to open your dashboard.',
              ),
            ),
          );
        }
      } else {
        await session.refreshUser(me);
      }
    } catch (_) {
      // Offline or signed out by the server: keep what we have.
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = EvtixScope.of(context).session;
    final signedIn = session.signedIn;
    // A different account always starts on its own home, never on a leftover buyer view.
    if (session.token != _userId) {
      _userId = session.token;
      _buyerView = false;
      _index = 0;
    }
    final mode = signedIn ? modeForRole(session.user?.role) : StaffMode.buyer;
    if (mode != StaffMode.buyer && !_buyerView) {
      return StaffShell(
        mode: mode,
        onBuyerView: () => Navigator.of(context).pushNamed(Routes.roles),
      );
    }
    return Scaffold(
      appBar: AppBar(
        title: const Text('Azantix'),
        actions: [
          IconButton(
            key: const Key('open-stories'),
            tooltip: 'Stories',
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => const StoriesScreen()),
            ),
            icon: Icon(Icons.auto_stories_outlined, color: EvtixColors.gold),
          ),
          if (signedIn && (session.user?.hasManyRoles ?? false))
            IconButton(
              key: const Key('switch-role'),
              tooltip: 'Switch role',
              onPressed: () => Navigator.of(context).pushNamed(Routes.roles),
              icon: Icon(Icons.badge_outlined, color: EvtixColors.gold),
            ),
          IconButton(
            tooltip: 'Privacy notice',
            onPressed: () => Navigator.of(context).pushNamed(Routes.privacy),
            icon: const Icon(Icons.privacy_tip_outlined),
          ),
          TextButton(
            onPressed: () =>
                Navigator.of(context)
                    .pushNamed(signedIn ? Routes.account : Routes.signIn),
            child: Text(
              signedIn ? 'Account' : 'Sign in',
              style: TextStyle(
                color: EvtixColors.gold,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
      body: IndexedStack(
        index: _index,
        children: const [
          BrowseScreen(),
          MarketScreen(),
          NearbyScreen(),
          TicketsScreen(),
          CampusScreen(),
          FollowingScreen(),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (index) => setState(() => _index = index),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.local_activity_outlined),
            selectedIcon: Icon(Icons.local_activity),
            label: 'Events',
          ),
          NavigationDestination(
            icon: Icon(Icons.storefront_outlined),
            selectedIcon: Icon(Icons.storefront),
            label: 'Market',
          ),
          NavigationDestination(
            icon: Icon(Icons.map_outlined),
            selectedIcon: Icon(Icons.map),
            label: 'Nearby',
          ),
          NavigationDestination(
            icon: Icon(Icons.qr_code_2_outlined),
            selectedIcon: Icon(Icons.qr_code_2),
            label: 'Tickets',
          ),
          NavigationDestination(
            icon: Icon(Icons.school_outlined),
            selectedIcon: Icon(Icons.school),
            label: 'Campus',
          ),
          NavigationDestination(
            icon: Icon(Icons.favorite_border),
            selectedIcon: Icon(Icons.favorite),
            label: 'Following',
          ),
        ],
      ),
    );
  }
}
