class UserProfile {
  const UserProfile({
    required this.id,
    required this.phone,
    required this.name,
    this.firstName = '',
    this.lastName = '',
    this.role = 'buyer',
    this.city = '',
    this.campus = '',
    this.campusEmail = '',
    this.campusVerified = false,
    this.affiliations = '',
    this.whatsappOptIn = false,
    this.cityNotices = false,
    this.referralCode = '',
    this.roles = const ['buyer'],
    this.registered = true,
    this.hasPasscode = false,
  });

  final String id;
  final String phone;
  final String name;
  final String firstName;
  final String lastName;
  final String role;
  final String city;
  final String campus;
  final String campusEmail;
  final bool campusVerified;
  final String affiliations;
  final bool whatsappOptIn;
  final bool cityNotices;
  final String referralCode;

  /// Roles granted to this number by a super admin (Explorer is always there).
  final List<String> roles;
  final bool registered;
  final bool hasPasscode;

  bool get hasManyRoles => roles.length > 1;

  factory UserProfile.fromJson(Map<String, dynamic> json) {
    return UserProfile(
      id: _s(json['id']),
      phone: _s(json['phone']),
      name: _s(json['name'], 'there'),
      firstName: _s(json['firstName']),
      lastName: _s(json['lastName']),
      role: _s(json['role'], 'buyer'),
      city: _s(json['city']),
      campus: _s(json['campus']),
      campusEmail: _s(json['campusEmail']),
      campusVerified: _b(json['campusVerified']),
      affiliations: _s(json['affiliations']),
      whatsappOptIn: _b(json['whatsappOptIn']),
      cityNotices: _b(json['cityNotices']),
      referralCode: _s(json['referralCode']),
      roles: json['roles'] is List && (json['roles'] as List).isNotEmpty
          ? (json['roles'] as List).map((r) => '$r').toList()
          : [_s(json['role'], 'buyer')],
      registered: json['registered'] == null ? true : _b(json['registered']),
      hasPasscode: _b(json['hasPasscode']),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'phone': phone,
        'name': name,
        'firstName': firstName,
        'lastName': lastName,
        'role': role,
        'city': city,
        'campus': campus,
        'campusEmail': campusEmail,
        'campusVerified': campusVerified,
        'affiliations': affiliations,
        'whatsappOptIn': whatsappOptIn,
        'cityNotices': cityNotices,
        'referralCode': referralCode,
        'roles': roles,
        'registered': registered,
        'hasPasscode': hasPasscode,
      };
}

/// What every sign-in route returns.
class AuthResult {
  const AuthResult({required this.accessToken, required this.user, this.refreshToken = '', this.needsRegistration = false});
  final String accessToken;
  final String refreshToken;
  final UserProfile user;
  final bool needsRegistration;
}

const roleLabels = {
  'buyer': 'Explorer',
  'organizer': 'Organiser',
  'crew': 'Crew',
  'affiliate': 'Affiliate',
  'ambassador': 'Campus ambassador',
  'vendor': 'Vendor',
  'staff': 'Gate staff',
  'scanner': 'Scanner',
  'supervisor': 'Door supervisor',
  'admin': 'Admin',
  'super_admin': 'Super admin',
};

String roleLabel(String role) => roleLabels[role] ?? role;

class TicketType {
  const TicketType({
    required this.id,
    required this.name,
    required this.price,
    required this.quantityAvailable,
    required this.maxPerOrder,
    this.description = '',
    this.soldOut = false,
    this.studentOnly = false,
    this.wasPrice,
    this.saleEndsAt,
    this.saleLeft,
  });

  final String id;
  final String name;

  /// What it costs right now (the sale price while a sale runs).
  final num price;

  /// The normal price, only while a sale runs.
  final num? wasPrice;
  final DateTime? saleEndsAt;

  /// Tickets left at the sale price when the organiser set a limit.
  final int? saleLeft;

  bool get onSale => wasPrice != null && wasPrice! > price;
  final int quantityAvailable;
  final int maxPerOrder;
  final String description;
  final bool soldOut;
  final bool studentOnly;

  factory TicketType.fromJson(Map<String, dynamic> json) {
    return TicketType(
      id: _s(json['id']),
      name: _s(json['name']),
      price: _n(json['price']),
      quantityAvailable: _i(json['quantityAvailable']),
      maxPerOrder: _i(json['maxPerOrder'], 8),
      description: _s(json['description']),
      soldOut: _b(json['soldOut']),
      studentOnly: _b(json['studentOnly']),
      wasPrice: _b(json['onSale']) && json['wasPrice'] != null ? _n(json['wasPrice']) : null,
      saleEndsAt: json['saleEndsAt'] == null ? null : DateTime.tryParse(json['saleEndsAt'].toString()),
      saleLeft: json['saleLeft'] == null ? null : _i(json['saleLeft']),
    );
  }
}

class EvtixEvent {
  const EvtixEvent({
    required this.id,
    required this.slug,
    required this.title,
    this.description = '',
    this.category = '',
    this.bannerImageUrl = '',
    this.startDateTime = '',
    this.venueName = '',
    this.venueAddress = '',
    this.city = '',
    this.lat,
    this.lng,
    this.country = 'ZA',
    this.currency = 'ZAR',
    this.campus = '',
    this.activity = '',
    this.studentGated = false,
    this.musicRights = false,
    this.feeAbsorbed = false,
    this.soldOut = false,
    this.interestedCount = 0,
    this.interested,
    this.ageRestriction = '',
    this.refundPolicy = '',
    this.organizerName = '',
    this.status = 'published',
    this.endDateTime = '',
    this.ticketTypes = const [],
    this.attendanceRegister = false,
    this.selfCheckinAllowed = false,
    this.repeatRule = '',
    this.featured = false,
    this.posterVersion,
    this.listingType = '',
    this.mapsUrl = '',
    this.averageRating,
    this.ratingCount = 0,
  });

  /// The organiser keeps a register (free RSVP, class, society meeting, service…).
  final bool attendanceRegister;

  /// Server rule: self check-in (venue QR / NFC sticker) is on. Off by default for paid events.
  final bool selfCheckinAllowed;

  /// Non-empty for an ongoing series (weekly classes, Sunday services…). One pass covers every session.
  final String repeatRule;

  /// Pinned by a super admin for the home carousel.
  final bool featured;

  /// Bumps when the poster changes, so cached images refresh.
  final int? posterVersion;

  /// "drop_in" for drop-in activities (services, choir practice, social sport, community meetups).
  final String listingType;

  /// Optional Google Maps share link saved by the organiser (V83).
  final String mapsUrl;

  /// Event star rating average and count (V84).
  final double? averageRating;
  final int ratingCount;

  bool get isSeries => repeatRule.isNotEmpty;

  /// Free when every ticket type costs nothing.
  bool get isFree => ticketTypes.isNotEmpty && ticketTypes.every((t) => t.price == 0);

  /// Poster URL with a cache-busting version, so a replaced poster shows straight away.
  String get posterUrl {
    if (bannerImageUrl.isEmpty || posterVersion == null) return bannerImageUrl;
    return '$bannerImageUrl${bannerImageUrl.contains('?') ? '&' : '?'}v=$posterVersion';
  }

  final String id;
  final String slug;
  final String title;
  final String description;
  final String category;
  final String bannerImageUrl;
  final String startDateTime;
  final String venueName;
  final String venueAddress;
  final String city;
  final double? lat;
  final double? lng;
  final String country;
  final String currency;
  final String campus;
  final String activity;
  final bool studentGated;
  final bool musicRights;
  final bool feeAbsorbed;
  final bool soldOut;
  final int interestedCount;
  final bool? interested;
  final String ageRestriction;
  final String refundPolicy;
  final String organizerName;

  /// published, cancelled, draft… Used to stop sales on cancelled events.
  final String status;
  final String endDateTime;
  final List<TicketType> ticketTypes;

  EvtixEvent copyWith({int? interestedCount, bool? interested}) {
    return EvtixEvent(
      id: id,
      slug: slug,
      title: title,
      description: description,
      category: category,
      bannerImageUrl: bannerImageUrl,
      startDateTime: startDateTime,
      venueName: venueName,
      venueAddress: venueAddress,
      city: city,
      lat: lat,
      lng: lng,
      country: country,
      currency: currency,
      campus: campus,
      activity: activity,
      studentGated: studentGated,
      musicRights: musicRights,
      feeAbsorbed: feeAbsorbed,
      soldOut: soldOut,
      interestedCount: interestedCount ?? this.interestedCount,
      interested: interested ?? this.interested,
      ageRestriction: ageRestriction,
      refundPolicy: refundPolicy,
      organizerName: organizerName,
      status: status,
      endDateTime: endDateTime,
      ticketTypes: ticketTypes,
      attendanceRegister: attendanceRegister,
      selfCheckinAllowed: selfCheckinAllowed,
      repeatRule: repeatRule,
      featured: featured,
      posterVersion: posterVersion,
      listingType: listingType,
      mapsUrl: mapsUrl,
      averageRating: averageRating,
      ratingCount: ratingCount,
    );
  }

  factory EvtixEvent.fromJson(Map<String, dynamic> json) {
    final types = json['ticketTypes'];
    final organizer = json['organizer'];
    return EvtixEvent(
      id: _s(json['id']),
      slug: _s(json['slug']),
      title: _s(json['title']),
      description: _s(json['description']),
      category: _s(json['category']),
      bannerImageUrl: _s(json['bannerImageUrl']),
      startDateTime: _s(json['startDateTime']),
      venueName: _s(json['venueName']),
      venueAddress: _s(json['venueAddress']),
      city: _s(json['city']),
      lat: _d(json['lat']),
      lng: _d(json['lng']),
      country: _s(json['country'], 'ZA'),
      currency: _s(json['currency'], 'ZAR'),
      campus: _s(json['campus']),
      activity: _s(json['activity']),
      studentGated: _b(json['studentGated']),
      musicRights: _b(json['musicRights']),
      feeAbsorbed: _b(json['feeAbsorbed']),
      soldOut: _b(json['soldOut']),
      interestedCount: _i(json['interestedCount']),
      interested: json.containsKey('interested') ? _b(json['interested']) : null,
      ageRestriction: _s(json['ageRestriction']),
      refundPolicy: _s(json['refundPolicy']),
      organizerName: organizer is Map ? _s(organizer['businessName']) : '',
      status: _s(json['status'], 'published'),
      endDateTime: _s(json['endDateTime']),
      ticketTypes: types is List
          ? types.whereType<Map>().map((row) => TicketType.fromJson(_map(row))).toList()
          : const [],
      attendanceRegister: _b(json['attendanceRegister']),
      selfCheckinAllowed: _b(json['selfCheckinAllowed']),
      repeatRule: _s(json['repeatRule']),
      featured: _b(json['featured']),
      posterVersion: json['posterVersion'] == null ? null : _i(json['posterVersion']),
      listingType: _s(json['listingType']),
      mapsUrl: _s(json['mapsUrl']),
      averageRating: _d(json['averageRating']),
      ratingCount: _i(json['ratingCount']),
    );
  }
}

class OrderLine {
  const OrderLine({required this.name, required this.quantity, required this.totalPrice});

  final String name;
  final int quantity;
  final num totalPrice;

  factory OrderLine.fromJson(Map<String, dynamic> json) {
    return OrderLine(name: _s(json['name']), quantity: _i(json['quantity']), totalPrice: _n(json['totalPrice']));
  }
}

class OrderTicket {
  const OrderTicket({required this.id, required this.bookingReference, required this.ticketType, required this.status});

  final String id;
  final String bookingReference;
  final String ticketType;
  final String status;

  factory OrderTicket.fromJson(Map<String, dynamic> json) {
    return OrderTicket(
      id: _s(json['id']),
      bookingReference: _s(json['bookingReference']),
      ticketType: _s(json['ticketType']),
      status: _s(json['status']),
    );
  }
}

class Order {
  const Order({
    required this.id,
    required this.status,
    required this.total,
    this.subtotal = 0,
    this.platformFee = 0,
    this.discountAmount = 0,
    this.saleSavings = 0,
    this.discountSource = '',
    this.promoNote = '',
    this.creditApplied = 0,
    this.rightsLevy = 0,
    this.addonsTotal = 0,
    this.currency = 'ZAR',
    this.free = false,
    this.secondsLeft = 0,
    this.rails = const [],
    this.eventTitle = '',
    this.eventId = '',
    this.venueName = '',
    this.startDateTime = '',
    this.country = 'ZA',
    this.cpaPolicy = '',
    this.cpaBand = '',
    this.cpaCash = 0,
    this.cpaCredit = 0,
    this.items = const [],
    this.tickets = const [],
  });

  final String id;
  final String status;
  final num total;
  final num subtotal;
  final num platformFee;
  final num discountAmount;

  /// What the sale price saved (already in the ticket prices unless a bigger promo replaced it).
  final num saleSavings;

  /// "sale" or "promo": the bigger discount wins.
  final String discountSource;

  /// The server's explanation after a promo code is tried while a sale runs.
  final String promoNote;
  final num creditApplied;
  final num rightsLevy;
  final num addonsTotal;
  final String currency;
  final bool free;
  final int secondsLeft;
  final List<String> rails;
  final String eventId;
  final String eventTitle;
  final String venueName;
  final String startDateTime;
  final String country;
  final String cpaPolicy;

  /// The server's refund quote: full_cash, half_credit, credit_only or too_late.
  final String cpaBand;
  final num cpaCash;
  final num cpaCredit;
  final List<OrderLine> items;
  final List<OrderTicket> tickets;

  bool get isFree => free || total == 0;

  factory Order.fromJson(Map<String, dynamic> json) {
    final event = json['event'];
    final eventMap = event is Map ? _map(event) : const <String, dynamic>{};
    final cpa = json['cpaQuote'];
    final rails = json['rails'];
    final items = json['items'];
    final tickets = json['tickets'];
    return Order(
      id: _s(json['id']),
      status: _s(json['status']),
      total: _n(json['total']),
      subtotal: _n(json['subtotal']),
      platformFee: _n(json['platformFee']),
      discountAmount: _n(json['discountAmount']),
      saleSavings: _n(json['saleSavings']),
      discountSource: _s(json['discountSource']),
      promoNote: _s(json['promoNote']),
      creditApplied: _n(json['creditApplied']),
      rightsLevy: _n(json['rightsLevy']),
      addonsTotal: _n(json['addonsTotal']),
      currency: _s(json['currency'], _s(eventMap['currency'], 'ZAR')),
      free: _b(json['free']),
      secondsLeft: _i(json['secondsLeft']),
      rails: rails is List ? rails.map((e) => e.toString()).toList() : const [],
      eventTitle: _s(eventMap['title']),
      eventId: _s(eventMap['id']),
      venueName: _s(eventMap['venueName']),
      startDateTime: _s(eventMap['startDateTime']),
      country: _s(eventMap['country'], 'ZA'),
      cpaPolicy: cpa is Map ? _s(cpa['policy']) : '',
      cpaBand: cpa is Map ? _s(cpa['band']) : '',
      cpaCash: cpa is Map ? _n(cpa['cash']) : 0,
      cpaCredit: cpa is Map ? _n(cpa['credit']) : 0,
      items: items is List ? items.whereType<Map>().map((row) => OrderLine.fromJson(_map(row))).toList() : const [],
      tickets: tickets is List ? tickets.whereType<Map>().map((row) => OrderTicket.fromJson(_map(row))).toList() : const [],
    );
  }
}

class Ticket {
  const Ticket({
    required this.id,
    required this.bookingReference,
    required this.status,
    required this.ticketType,
    this.qrData = '',
    this.nfcUid = '',
    this.eventTitle = '',
    this.venueName = '',
    this.city = '',
    this.bannerImageUrl = '',
    this.startDateTime = '',
    this.windowHours = 4,
    this.eventId = '',
    this.rotatingKey = '',
    this.serverTime = '',
    this.holderName = '',
    this.seatLabel = '',
    this.raw = const {},
  });

  final String eventId;

  /// Per-ticket secret for rotating (VULA3) codes. Only the holder gets it; the phone draws codes offline.
  final String rotatingKey;
  final String serverTime;
  final String holderName;

  /// Reserved seat, e.g. "B7" or "Table 7, seat 3". Empty for general admission.
  final String seatLabel;

  bool get seated => seatLabel.isNotEmpty;

  /// The JSON this ticket came from, kept so the ticket can be saved on the phone for offline use.
  final Map<String, dynamic> raw;

  bool get rotates => rotatingKey.isNotEmpty;

  final String id;
  final String bookingReference;
  final String status;
  final String ticketType;
  final String qrData;
  final String nfcUid;
  final String eventTitle;
  final String venueName;
  final String bannerImageUrl;
  final String city;
  final String startDateTime;
  final int windowHours;

  factory Ticket.fromJson(Map<String, dynamic> json) {
    final event = json['event'];
    final eventMap = event is Map ? _map(event) : const <String, dynamic>{};
    return Ticket(
      id: _s(json['id']),
      bookingReference: _s(json['bookingReference']),
      status: _s(json['status']),
      ticketType: _s(json['ticketType']),
      qrData: _s(json['qrData']),
      nfcUid: _s(json['nfcUid']),
      eventTitle: _s(eventMap['title']),
      venueName: _s(eventMap['venueName']),
      city: _s(eventMap['city']),
      bannerImageUrl: _s(eventMap['bannerImageUrl']),
      startDateTime: _s(eventMap['startDateTime']),
      windowHours: _i(json['windowHours'], 4),
      eventId: _s(eventMap['id']),
      rotatingKey: _s(json['rotatingKey']),
      serverTime: _s(json['serverTime']),
      seatLabel: _s(json['seatLabel']),
      holderName: _s(json['holderName']),
      raw: json,
    );
  }
}

class CartLine {
  const CartLine(this.ticketTypeId, this.quantity);
  final String ticketTypeId;
  final int quantity;
}

class StokvelPool {
  const StokvelPool({
    required this.id,
    required this.name,
    required this.status,
    required this.target,
    required this.pooled,
    required this.eventTitle,
  });

  final String id;
  final String name;
  final String status;
  final num target;
  final num pooled;
  final String eventTitle;

  factory StokvelPool.fromJson(Map<String, dynamic> json) {
    final event = json['event'];
    return StokvelPool(
      id: _s(json['id']),
      name: _s(json['name']),
      status: _s(json['status']),
      target: _n(json['targetAmount']),
      pooled: _n(json['pooled']),
      eventTitle: event is Map ? _s(event['title']) : '',
    );
  }
}

class ApiException implements Exception {
  ApiException(this.message, this.status);
  final String message;
  final int status;

  @override
  String toString() => message;
}

String _s(Object? value, [String fallback = '']) {
  if (value == null) return fallback;
  final text = value.toString();
  return text == 'null' ? fallback : text;
}

bool _b(Object? value) {
  if (value is bool) return value;
  if (value is num) return value != 0;
  if (value is String) return value.toLowerCase() == 'true';
  return false;
}

int _i(Object? value, [int fallback = 0]) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  return int.tryParse(value?.toString() ?? '') ?? fallback;
}

num _n(Object? value) {
  if (value is num) return value;
  return num.tryParse(value?.toString() ?? '') ?? 0;
}

double? _d(Object? value) {
  if (value == null) return null;
  if (value is num) return value.toDouble();
  return double.tryParse(value.toString());
}

Map<String, dynamic> _map(Object? value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return value.map((key, val) => MapEntry(key.toString(), val));
  return {};
}

Map<String, dynamic> asJsonMap(Object? value) => _map(value);
String jsonStr(Object? value, [String fallback = '']) => _s(value, fallback);
bool jsonBool(Object? value) => _b(value);
int jsonInt(Object? value, [int fallback = 0]) => _i(value, fallback);
