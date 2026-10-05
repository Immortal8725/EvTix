import 'package:evtix_buyer/api/models.dart';

EvtixEvent sampleEvent() {
  return const EvtixEvent(
    id: 'e1',
    slug: 'kasi-soul',
    title: 'Kasi Soul Night',
    description: 'A Friday room in Braamfontein.',
    category: 'music',
    startDateTime: '2026-10-16T18:00:00+02:00',
    venueName: 'The Lyric Theatre',
    venueAddress: 'Braamfontein',
    city: 'Johannesburg',
    country: 'ZA',
    currency: 'ZAR',
    lat: -26.194,
    lng: 28.035,
    interestedCount: 12,
    interested: false,
    ticketTypes: [
      TicketType(id: 'ga', name: 'General admission', price: 350, quantityAvailable: 40, maxPerOrder: 6, description: 'Standing'),
    ],
  );
}

EvtixEvent capeEvent({int interested = 12, String slug = 'kasi-soul', String title = 'Kasi Soul Night'}) {
  return EvtixEvent(
    id: slug,
    slug: slug,
    title: title,
    city: 'Cape Town',
    country: 'ZA',
    currency: 'ZAR',
    venueName: 'The Assembly',
    lat: -33.9255,
    lng: 18.423,
    interestedCount: interested,
    startDateTime: '2026-10-16T20:00:00+02:00',
    ticketTypes: const [TicketType(id: 'ga', name: 'GA', price: 350, quantityAvailable: 20, maxPerOrder: 4)],
  );
}

Order sampleOrder({String status = 'held', bool free = false, String country = 'ZA', List<String>? rails}) {
  return Order(
    id: 'o1',
    status: status,
    total: free ? 0 : 364,
    subtotal: free ? 0 : 350,
    platformFee: free ? 0 : 14,
    currency: country == 'NG' ? 'NGN' : country == 'KE' ? 'KES' : 'ZAR',
    free: free,
    secondsLeft: 540,
    rails: rails ?? const ['card', 'capitec', 'eft', 'snapscan', 'voucher'],
    eventTitle: 'Kasi Soul Night',
    venueName: 'The Lyric Theatre',
    startDateTime: '2026-10-16T18:00:00+02:00',
    country: country,
    items: const [OrderLine(name: 'General admission', quantity: 1, totalPrice: 350)],
  );
}

Ticket sampleTicket() {
  return const Ticket(
    id: 't1',
    bookingReference: 'EVT-7K2M',
    status: 'valid',
    ticketType: 'General admission',
    qrData: 'evtix.ticket.EVT-7K2M.window.1',
    eventTitle: 'Kasi Soul Night',
    venueName: 'The Lyric Theatre',
    city: 'Johannesburg',
    startDateTime: '2026-10-16T18:00:00+02:00',
    windowHours: 4,
  );
}
