import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/location/geo_fix.dart';
import 'package:evtix_buyer/logic/nearby_alerts.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/nearby_alerts_screen.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'capture_test.dart' show loadBrandFonts, shoot;
import 'support/fake_api.dart';

const consent = 'Azantix keeps only a rough area (the nearest town and a 5 km square) and when it last changed, so we can tell '
    'you about events near you from organisers, artists, venues and societies you follow and categories you like. We never '
    'keep a trail of where you have been: each new area replaces the last. At most one message per new area and three a day. '
    'Switch it off or delete your area any time.';

// DEMO DATA for tests and screenshots. Spar Carols and The SIDEPOCKET Special are real Pretoria external listings;
// "[DEMO] Nomsa Live" is made up.
const sampleDigest = 'Near Pretoria: 3 events for you\n'
    "You're near Pretoria. Upcoming events that match what you follow:\n"
    '• Spar Carols by Candlelight presented by Jacaranda FM · Thu 3 Dec, 19:00 · SunBet Arena, Time Square · Tickets sold elsewhere (Tickets on Sun International) · you marked it interested /events/spar-carols-by-candlelight-presented-by-jacaranda-fm-c1f0\n'
    '• [DEMO] Nomsa Live: Centurion Sundowner · Sun 6 Dec, 17:00 · [DEMO] Centurion Lake · an organiser you follow /events/demo-nomsa-centurion\n'
    '• The SIDEPOCKET Special · Fri 4 Dec, 19:00 · South African State Theatre – Malombo Theatre · Tickets sold elsewhere (Tickets on Webtickets) · a category you like /events/the-sidepocket-special-4242\n'
    'Turn these off any time in Messages > Nearby alerts.';

Map<String, dynamic> settings({required bool on}) => {
      'enabled': on,
      'radiusKm': 30,
      'categories': on ? ['comedy'] : <String>[],
      'area': on ? {'label': 'Pretoria', 'changedAt': '2026-12-02T08:58:57Z'} : null,
      'pushReady': false,
      'consentText': consent,
      'limits': {'perAreaChange': 1, 'perDay': 3, 'eventsPerMessage': 5},
    };

Future<FakeApi> pump(WidgetTester tester, {required bool on, GeoFix? fix}) async {
  final api = FakeApi(staffData: {
    '/api/v1/me/nearby-alerts': settings(on: on),
    '/api/v1/me/nearby-alerts/position': {'enabled': true, 'area': 'Pretoria', 'moved': false, 'digest': {'sent': false, 'reason': 'first_area'}},
    '/api/v1/notifications/my': {
      'notifications': on
          ? [
              {'id': 'n1', 'template': 'nearby_digest', 'channel': 'inapp', 'body': sampleDigest},
              {'id': 'n2', 'template': 'follow_announce', 'channel': 'inapp', 'body': 'Not a digest'},
            ]
          : [],
    },
  });
  final session = Session(MemorySessionStore());
  await session.adopt('t', UserProfile(id: 'u', phone: '0', name: 'Thandi', role: 'buyer'));
  await tester.pumpWidget(EvtixScope(
    api: api,
    session: session,
    readLocation: () async => fix,
    openUrl: (u) async => true,
    child: MaterialApp(
      theme: evtixTheme(Brightness.dark),
      debugShowCheckedModeBanner: false,
      home: const RepaintBoundary(key: Key('shot'), child: NearbyAlertsScreen()),
    ),
  ));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 100));
  return api;
}

void phone(WidgetTester tester, {double height = 2532}) {
  tester.view.physicalSize = Size(1170, height);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  test('the phone sends only a ~5 km square', () {
    final c = coarsen(-25.741234, 28.213987);
    expect(c.lat, -25.75);
    expect(c.lng, 28.2);
    expect(kmBetween(-25.741234, 28.213987, c.lat, c.lng), lessThan(4));
  });

  test('report on first check, then only after a 20 km move', () {
    final pta = coarsen(-25.74, 28.21);
    expect(shouldReport(null, pta), isTrue);
    expect(shouldReport(pta, coarsen(-25.7487, 28.238)), isFalse);
    expect(shouldReport(pta, coarsen(-26.1076, 28.0567)), isTrue);
  });

  test('digest parsing keeps links and marks external listings', () {
    final d = Digest.parse(sampleDigest);
    expect(d.title, 'Near Pretoria: 3 events for you');
    expect(d.items, hasLength(3));
    expect(d.items[0].slug, 'spar-carols-by-candlelight-presented-by-jacaranda-fm-c1f0');
    expect(d.items[0].soldElsewhere, isTrue);
    expect(d.items[0].seller, 'Tickets sold elsewhere (Tickets on Sun International)');
    expect(d.items[0].details, isNot(contains('Tickets sold elsewhere')));
    expect(d.items[1].soldElsewhere, isFalse);
  });

  test('outcome text', () {
    expect(PositionOutcome.fromJson({'enabled': false}).message, '');
    expect(PositionOutcome.fromJson({'enabled': true, 'digest': {'sent': true, 'title': 'Near Durban: 1 event for you'}}).message, contains('Durban'));
    expect(PositionOutcome.fromJson({'enabled': true, 'digest': {'sent': false, 'reason': 'rate_limited'}}).message, '');
  });

  testWidgets('off by default with the POPIA note; switching on asks location once and sends a rounded cell', (tester) async {
    phone(tester);
    await loadBrandFonts();
    final api = await pump(tester, on: false, fix: const GeoFix(-25.741234, 28.213987));
    expect(tester.widget<Switch>(find.byKey(const Key('nearby-toggle'))).value, isFalse);
    expect(find.textContaining('never keep a trail'), findsOneWidget);
    expect(api.calls.where((c) => c.contains('position')), isEmpty);
    await shoot(tester, 'nearby-alerts-off');
    // The server answers the PUT with the saved (now on) settings.
    api.staffData['/api/v1/me/nearby-alerts'] = settings(on: true);
    await tester.tap(find.byKey(const Key('nearby-toggle')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    expect(api.calls, contains('staff:PUT:/api/v1/me/nearby-alerts'));
    final put = api.bodies[api.calls.indexOf('staff:PUT:/api/v1/me/nearby-alerts')] as Map;
    expect(put['enabled'], isTrue);
    final i = api.calls.indexOf('staff:POST:/api/v1/me/nearby-alerts/position');
    expect(i, greaterThan(-1));
    expect(api.bodies[i], {'lat': -25.75, 'lng': 28.2});
  });

  testWidgets('on: shows the area, ticked categories and the digest with Tickets sold elsewhere', (tester) async {
    phone(tester, height: 6600);
    await loadBrandFonts();
    final api = await pump(tester, on: true);
    expect(tester.widget<Switch>(find.byKey(const Key('nearby-toggle'))).value, isTrue);
    expect(find.text('Your area: near Pretoria'), findsOneWidget);
    expect(tester.widget<ChoiceChip>(find.byKey(const Key('nearby-cat-comedy'))).selected, isTrue);
    expect(find.text('Near Pretoria: 3 events for you'), findsOneWidget);
    expect(find.text('Tickets sold elsewhere (Tickets on Sun International)'), findsOneWidget);
    expect(find.text('Not a digest'), findsNothing);
    await shoot(tester, 'nearby-alerts-on-with-digest');
    await tester.tap(find.byKey(const Key('nearby-delete')));
    await tester.pump();
    expect(api.calls, contains('staff:DELETE:/api/v1/me/nearby-alerts'));
  });
}
