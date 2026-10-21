import 'package:evtix_buyer/api/http_api.dart';
import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/sale.dart';
import 'package:evtix_buyer/screens/checkout_screen.dart';
import 'package:evtix_buyer/screens/event_screen.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'capture_test.dart' show loadBrandFonts, shoot;
import 'support/fake_api.dart';
import 'support/samples.dart';

EvtixEvent saleEvent() {
  final base = sampleEvent();
  return EvtixEvent(
    id: base.id,
    slug: base.slug,
    title: base.title,
    description: base.description,
    category: base.category,
    startDateTime: base.startDateTime,
    venueName: base.venueName,
    venueAddress: base.venueAddress,
    city: base.city,
    country: base.country,
    currency: base.currency,
    ticketTypes: [
      TicketType.fromJson({
        'id': 'ga',
        'name': 'General admission',
        'price': 280,
        'basePrice': 350,
        'onSale': true,
        'wasPrice': 350,
        'saleEndsAt': '2026-10-23T16:00:00Z',
        'saleLeft': 37,
        'quantityAvailable': 40,
        'maxPerOrder': 6,
        'description': 'Standing',
      }),
      const TicketType(id: 'vip', name: 'VIP', price: 850, quantityAvailable: 10, maxPerOrder: 4, description: 'Lounge'),
    ],
  );
}

Order saleOrder({String note = ''}) => Order(
      id: 'o1',
      status: 'held',
      total: 606.20,
      subtotal: 560,
      platformFee: 23.80,
      rightsLevy: 22.40,
      saleSavings: 140,
      discountSource: 'sale',
      promoNote: note,
      secondsLeft: 540,
      rails: const ['card', 'capitec', 'eft'],
      eventTitle: 'Kasi Soul Night',
      venueName: 'The Lyric Theatre',
      startDateTime: '2026-10-16T18:00:00+02:00',
      items: const [OrderLine(name: 'General admission', quantity: 2, totalPrice: 560)],
    );

void main() {
  test('% off is rounded down and only for a real saving', () {
    expect(percentOff(350, 280), 20);
    expect(percentOff(300, 199), 33);
    expect(percentOff(350, 350), 0);
  });

  test('sale end reads in South African time', () {
    final now = DateTime.utc(2026, 10, 21, 10);
    expect(saleEndsLabel(DateTime.utc(2026, 10, 23, 16), now: now), 'Sale ends Fri 23 Oct 18:00');
    expect(saleEndsLabel(DateTime.utc(2026, 10, 21, 16), now: now), 'Sale ends today 18:00');
    expect(saleEndsLabel(null), '');
  });

  test('a ticket is only on sale when the server says so and the was price is higher', () {
    expect(saleEvent().ticketTypes.first.onSale, isTrue);
    expect(TicketType.fromJson({'id': 'a', 'price': 350, 'wasPrice': 400}).onSale, isFalse);
    expect(TicketType.fromJson({'id': 'a', 'price': 350}).onSale, isFalse);
  });

  test('applying a promo during a sale carries the server explanation', () async {
    final c = MockClient((r) async {
      if (r.method == 'POST') {
        return http.Response('{"applied":false,"kept":"sale","message":"The sale already saves you R140.00. The bigger discount wins."}', 200);
      }
      return http.Response('{"id":"o1","status":"held","total":606.2,"subtotal":560,"saleSavings":140,"discountSource":"sale"}', 200);
    });
    final o = await HttpEvtixApi(baseUrl: 'https://x.test', client: c).applyPromo('o1', 'SMALL10');
    expect(o.saleSavings, 140);
    expect(o.discountSource, 'sale');
    expect(o.promoNote, contains('bigger discount wins'));
  });

  testWidgets('event page shows was/now; checkout shows the sale and the bigger-discount rule (captured)', (tester) async {
    await loadBrandFonts();
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    Future<void> show(Widget child, Order held) async {
      await tester.pumpWidget(EvtixScope(
        api: FakeApi(held: held),
        session: Session(MemorySessionStore()),
        readLocation: () async => null,
        openUrl: (_) async => true,
        child: MaterialApp(
          debugShowCheckedModeBanner: false,
          theme: evtixTheme(),
          home: RepaintBoundary(key: const Key('shot'), child: child),
        ),
      ));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
    }

    await show(EventScreen(slug: 'kasi-soul', initial: saleEvent()), saleOrder());
    for (var i = 0; i < 6 && find.byKey(const Key('sale-ga')).evaluate().isEmpty; i++) {
      await tester.drag(find.byType(Scrollable).first, const Offset(0, -300));
      await tester.pump();
    }
    expect(find.byKey(const Key('sale-ga')), findsOneWidget);
    expect(find.text('20% off'), findsOneWidget);
    expect(find.textContaining('37 left at this price'), findsOneWidget);
    await tester.ensureVisible(find.byKey(const Key('sale-ga')));
    await tester.pump();
    await shoot(tester, 'app-event-sale');

    final noted = saleOrder(note: 'The sale already saves you R140.00, more than SMALL10 (R70.00). You keep the sale price. The bigger discount wins.');
    await show(CheckoutScreen(orderId: 'o1', initial: noted, tick: false), noted);
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('Sale price (in the ticket price)'), findsOneWidget);
    expect(find.textContaining('bigger discount wins'), findsWidgets);
    await shoot(tester, 'app-checkout-sale');
  });
}
