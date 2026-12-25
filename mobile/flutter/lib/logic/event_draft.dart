/// What an organiser has typed so far in the in-app create-event flow.
/// Field names match POST /api/v1/events; the server re-validates and names
/// any missing field, so these checks are only there to stop a wasted trip.
class TicketDraft {
  TicketDraft({this.name = '', this.price = '', this.quantity = '', this.maxPerOrder = '10', this.studentOnly = false, this.description = ''});

  String name;
  String price;
  String quantity;
  String maxPerOrder;
  bool studentOnly;

  /// Shown to explorers under the ticket name, e.g. "Lounge access and a welcome drink".
  String description;

  Map<String, Object?> toJson() => {
        'name': name.trim(),
        'price': num.tryParse(price.trim()) ?? 0,
        'quantity': int.tryParse(quantity.trim()) ?? 0,
        'description': description.trim(),
        'maxPerOrder': int.tryParse(maxPerOrder.trim()) ?? 10,
        'studentOnly': studentOnly,
      };
}

const eventCategories = ['nightlife', 'music', 'religious', 'community', 'sports'];
const ageOptions = {'none': 'All ages', '18+': '18+', '21+': '21+'};
/// Refund policy shown to explorers. Consumer Protection Act refunds for
/// cancelled or changed events always apply on top of this.
const refundPolicies = {
  'standard': 'Full refund up to 48 hours before doors. Within 48 hours, credit only.',
  'week': 'Full refund up to 7 days before the event. After that, credit only.',
  'strict': 'No refunds unless the event is cancelled, moved or materially changed.',
  'custom': 'Write my own',
};

enum CreateStep { details, when, venue, banner, tickets, refunds, review }

String stepTitle(CreateStep s) => switch (s) {
      CreateStep.details => 'Details',
      CreateStep.when => 'Date and time',
      CreateStep.venue => 'Venue',
      CreateStep.banner => 'Banner',
      CreateStep.tickets => 'Ticket types',
      CreateStep.refunds => 'Refund policy',
      CreateStep.review => 'Review',
    };

class EventDraft {
  String title = '';
  String description = '';
  String category = 'music';
  String ageRestriction = 'none';
  DateTime? start;
  DateTime? end;
  String venueName = '';
  String venueAddress = '';
  String city = '';
  String lat = '';
  String lng = '';
  String bannerUrl = '';
  String refundPolicy = 'standard';
  String customRefund = '';
  final tickets = <TicketDraft>[TicketDraft(name: 'General')];

  /// Plain-language problems that block moving past [step]. Empty means fine.
  List<String> problems(CreateStep step) {
    final out = <String>[];
    switch (step) {
      case CreateStep.details:
        if (title.trim().length < 3) out.add('Add a title (at least 3 letters)');
        if (description.trim().isEmpty) out.add('Add a short description');
        if (!eventCategories.contains(category)) out.add('Pick a category');
      case CreateStep.when:
        if (start == null) out.add('Pick a start date and time');
        if (end == null) out.add('Pick an end date and time');
        if (start != null && end != null && !end!.isAfter(start!)) out.add('The end must be after the start');
      case CreateStep.venue:
        if (venueName.trim().isEmpty) out.add('Add the venue name');
        if (venueAddress.trim().isEmpty) out.add('Add the venue address');
        if (city.trim().isEmpty) out.add('Add the city');
        final hasLat = lat.trim().isNotEmpty, hasLng = lng.trim().isNotEmpty;
        if (hasLat != hasLng) out.add('Drop one pin: add both latitude and longitude');
        if (hasLat && hasLng) {
          final a = double.tryParse(lat.trim()), o = double.tryParse(lng.trim());
          if (a == null || o == null || a < -90 || a > 90 || o < -180 || o > 180) out.add('That pin is not a valid place');
        }
      case CreateStep.banner:
        final u = bannerUrl.trim();
        if (u.isNotEmpty && !(u.startsWith('https://') || u.startsWith('http://'))) out.add('The image link must start with https://');
      case CreateStep.tickets:
        if (tickets.isEmpty) out.add('Add at least one ticket type');
        for (var i = 0; i < tickets.length; i++) {
          final t = tickets[i];
          final n = 'Ticket ${i + 1}';
          if (t.name.trim().isEmpty) out.add('$n needs a name');
          final p = num.tryParse(t.price.trim());
          if (p == null || p < 0) out.add('$n needs a price (0 for free)');
          final q = int.tryParse(t.quantity.trim());
          if (q == null || q < 1) out.add('$n needs a quantity of at least 1');
          final m = int.tryParse(t.maxPerOrder.trim());
          if (m == null || m < 1) out.add('$n needs a max per order of at least 1');
        }
      case CreateStep.refunds:
        if (!refundPolicies.containsKey(refundPolicy)) out.add('Pick a refund policy');
        if (refundPolicy == 'custom' && customRefund.trim().length < 10) out.add('Write your refund policy (at least 10 letters)');
      case CreateStep.review:
        for (final s in CreateStep.values) {
          if (s != CreateStep.review) out.addAll(problems(s));
        }
    }
    return out;
  }

  String get refundText => refundPolicy == 'custom' ? customRefund.trim() : refundPolicies[refundPolicy] ?? '';

  Map<String, Object?> toJson() => {
        'title': title.trim(),
        'description': description.trim(),
        'category': category,
        'ageRestriction': ageRestriction,
        'audience': 'everyone',
        'country': 'ZA',
        'startDateTime': start?.toUtc().toIso8601String(),
        'endDateTime': end?.toUtc().toIso8601String(),
        'venueName': venueName.trim(),
        'venueAddress': venueAddress.trim(),
        'city': city.trim(),
        if (lat.trim().isNotEmpty && lng.trim().isNotEmpty) ...{
          'lat': double.tryParse(lat.trim()),
          'lng': double.tryParse(lng.trim()),
        },
        if (bannerUrl.trim().isNotEmpty) 'bannerImageUrl': bannerUrl.trim(),
        'refundPolicy': refundText,
        'ticketTypes': [for (final t in tickets) t.toJson()],
      };
}
