import 'package:flutter/material.dart';

import 'api/evtix_api.dart';
import 'location/geo_fix.dart';
import 'logic/links.dart';
import 'logic/pay.dart';
import 'routes.dart';
import 'scope.dart';
import 'screens/account_screen.dart';
import 'screens/browse_screen.dart';
import 'screens/campus_screen.dart';
import 'screens/checkout_screen.dart';
import 'screens/event_screen.dart';
import 'screens/nearby_screen.dart';
import 'screens/order_screen.dart';
import 'screens/pay_screen.dart';
import 'screens/privacy_screen.dart';
import 'screens/sign_in_screen.dart';
import 'screens/stokvels_screen.dart';
import 'screens/ticket_screen.dart';
import 'screens/tickets_screen.dart';
import 'session/session.dart';
import 'logic/staff_mode.dart';
import 'screens/staff/staff_shell.dart';
import 'theme/brand.dart';

class EvtixApp extends StatelessWidget {
  const EvtixApp({
    super.key,
    required this.api,
    required this.session,
    required this.readLocation,
    required this.openUrl,
  });

  final EvtixApi api;
  final Session session;
  final LocationReader readLocation;
  final UrlOpener openUrl;

  @override
  Widget build(BuildContext context) {
    return EvtixScope(
      api: api,
      session: session,
      readLocation: readLocation,
      openUrl: openUrl,
      child: MaterialApp(
        title: 'Azantix',
        debugShowCheckedModeBanner: false,
        theme: evtixTheme(),
        home: const HomeShell(),
        onGenerateRoute: evtixRoute,
      ),
    );
  }
}

Route<dynamic> evtixRoute(RouteSettings settings) {
  final link = parseAppLink(settings.name ?? '');
  if (link?.kind == 'event') {
    return MaterialPageRoute<void>(settings: settings, builder: (_) => EventScreen(slug: link!.id));
  }
  final page = switch (settings.name) {
    Routes.signIn => const SignInScreen(),
    Routes.privacy => const PrivacyScreen(),
    Routes.account => const AccountScreen(),
    Routes.event => EventScreen(slug: settings.arguments! as String),
    Routes.checkout => CheckoutScreen(orderId: settings.arguments! as String),
    Routes.pay => _pay(settings.arguments! as PayArgs),
    Routes.order => OrderScreen(orderId: settings.arguments! as String),
    Routes.ticket => TicketScreen(ticketId: settings.arguments! as String),
    Routes.stokvels => const StokvelsScreen(),
    _ => const HomeShell(),
  };
  return MaterialPageRoute<void>(settings: settings, builder: (_) => page);
}

Widget _pay(PayArgs args) {
  return PayScreen(orderId: args.orderId, next: args.next, methodLabel: args.methodLabel);
}

class HomeShell extends StatelessWidget {
  const HomeShell({super.key});

  @override
  Widget build(BuildContext context) {
    final session = EvtixScope.of(context).session;
    return ListenableBuilder(
      listenable: session,
      builder: (context, _) {
        return const _ShellBody();
      },
    );
  }
}

class _ShellBody extends StatefulWidget {
  const _ShellBody();

  @override
  State<_ShellBody> createState() => _ShellBodyState();
}

class _ShellBodyState extends State<_ShellBody> {
  var _index = 0;
  var _buyerView = false;

  @override
  Widget build(BuildContext context) {
    final session = EvtixScope.of(context).session;
    final signedIn = session.signedIn;
    final mode = signedIn ? modeForRole(session.user?.role) : StaffMode.buyer;
    if (mode != StaffMode.buyer && !_buyerView) {
      return StaffShell(mode: mode, onBuyerView: () => setState(() => _buyerView = true));
    }
    return Scaffold(
      appBar: AppBar(
        title: const Text('Azantix'),
        actions: [
          if (mode != StaffMode.buyer)
            IconButton(
              tooltip: '${modeLabel(mode)} mode',
              onPressed: () => setState(() => _buyerView = false),
              icon: const Icon(Icons.badge_outlined, color: EvtixColors.gold),
            ),
          IconButton(
            tooltip: 'Privacy notice',
            onPressed: () => Navigator.of(context).pushNamed(Routes.privacy),
            icon: const Icon(Icons.privacy_tip_outlined),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pushNamed(signedIn ? Routes.account : Routes.signIn),
            child: Text(signedIn ? 'Account' : 'Sign in', style: const TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700)),
          ),
        ],
      ),
      body: IndexedStack(
        index: _index,
        children: const [
          BrowseScreen(),
          NearbyScreen(),
          TicketsScreen(),
          CampusScreen(),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (index) => setState(() => _index = index),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.local_activity_outlined), selectedIcon: Icon(Icons.local_activity), label: 'Events'),
          NavigationDestination(icon: Icon(Icons.map_outlined), selectedIcon: Icon(Icons.map), label: 'Nearby'),
          NavigationDestination(icon: Icon(Icons.qr_code_2_outlined), selectedIcon: Icon(Icons.qr_code_2), label: 'Tickets'),
          NavigationDestination(icon: Icon(Icons.school_outlined), selectedIcon: Icon(Icons.school), label: 'Campus'),
        ],
      ),
    );
  }
}
