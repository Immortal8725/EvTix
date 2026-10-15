Map<String, Map<String, dynamic>> staffSamples() => {
      '/api/v1/organizer/payouts/summary': {
        'bank': {'bankName': 'Capitec', 'account': '•••• 7890', 'holder': 'Nomsa Live Pty Ltd', 'branchCode': '470010', 'accountType': 'cheque', 'status': 'verified'},
        'banks': ['absa', 'capitec', 'fnb', 'nedbank', 'standard bank'],
        'totals': [
          {'status': 'paid', 'count': 2, 'amount': 18450.0},
          {'status': 'approved', 'count': 1, 'amount': 3200.0},
          {'status': 'pending', 'count': 3, 'amount': 7410.5},
        ],
        'payouts': [
          {'id': 'p1', 'amount': 3200.0, 'status': 'approved', 'kind': 'sale', 'scheduledFor': '2026-10-16T10:00:00Z', 'eventTitle': 'Amapiano After Dark'},
          {'id': 'p2', 'amount': 12000.0, 'status': 'paid', 'kind': 'sale', 'paidAt': '2026-10-10T09:00:00Z', 'bankReference': 'CAP 20261010 0001', 'eventTitle': 'Soweto Jazz Picnic'},
          {'id': 'p3', 'amount': 1850.0, 'status': 'pending', 'kind': 'reserve', 'scheduledFor': '2026-11-23T21:00:00Z', 'eventTitle': 'Soweto Jazz Picnic'},
        ],
        'providerLive': false,
      },
      '/api/v1/organizer/events': {
        'events': [
          {'id': 'e1', 'title': 'Amapiano After Dark — Braamfontein', 'status': 'published', 'startDateTime': '2026-10-24T21:00:00+02:00', 'venueName': 'Kitcheners'},
          {'id': 'e2', 'title': 'Jazz on the Lawn', 'status': 'published', 'startDateTime': '2026-11-07T15:00:00+02:00', 'venueName': 'Zoo Lake'},
          {'id': 'e3', 'title': 'Gospel Sunrise', 'status': 'draft', 'startDateTime': '2026-12-06T06:00:00+02:00', 'venueName': 'Union Buildings'},
        ]
      },
      '/api/v1/organizer/crew': {
        'bookings': [
          {'name': 'Thandiwe', 'role': 'sound', 'eventTitle': 'Amapiano After Dark', 'shift': 'Sound check 17:30, doors 19:00 to 02:00', 'status': 'booked'},
        ]
      },
      '/api/v1/mobile/organiser/events/e1/summary': {
        'title': 'Amapiano After Dark — Braamfontein',
        'description': 'Deep amapiano all night.',
        'tickets': {'issued': 142, 'checkedIn': 37},
        'sales': {'paidOrders': 118, 'gross': 48650},
        'ticketTypes': [
          {'id': 't1', 'name': 'General Admission', 'price': 350, 'quantity': 300, 'sold': 112, 'available': 186},
          {'id': 't2', 'name': 'VIP Lounge', 'price': 750, 'quantity': 60, 'sold': 24, 'available': 36},
        ],
        'doorTill': [
          {'tender': 'cash', 'count': 9, 'amount': 3150},
          {'tender': 'card', 'count': 4, 'amount': 1400},
        ],
        'staff': [
          {'name': 'Sipho', 'role': 'scanner', 'gate': 'Main', 'scanCount': 37},
        ],
        'crew': [
          {'name': 'Thandiwe', 'role': 'sound', 'shift': 'Sound check 17:30, doors 19:00 to 02:00', 'status': 'booked'},
        ],
      },
      '/api/v1/admin/overview': {'pendingOrganisers': 1, 'openReports': 2, 'liveEvents': 5, 'activeEvents': 4, 'todaySales': 18450, 'todayOrders': 37, 'adminRefundLimit': 1000, 'pendingPayouts': 1},
      '/api/v1/admin/applications': {
        'organisers': [
          {'id': 'o9', 'businessName': 'Aisha Patel Events', 'firstName': 'Aisha', 'lastName': 'Patel', 'phone': '0824444444', 'businessType': 'sole_prop'},
        ]
      },
      '/api/v1/admin/reports': {
        'reports': [
          {'id': 'r1', 'kind': 'dispute', 'reason': 'Paid twice for one General Admission ticket. Please check.', 'reporter': 'Thabo', 'createdAt': '2026-10-14T12:10:00+02:00'},
          {'id': 'r2', 'kind': 'report', 'reason': 'Poster says free entry before 21:00 but checkout charges full price.', 'reporter': 'Thabo', 'createdAt': '2026-10-14T11:02:00+02:00'},
        ]
      },
      '/api/v1/admin/events': {'events': []},
      '/api/v1/super/admins': {
        'admins': [
          {'id': 'u1', 'firstName': 'Lerato', 'lastName': 'Dlamini', 'phone': '0820000000', 'role': 'super_admin'},
          {'id': 'u2', 'firstName': 'Zanele', 'lastName': 'Mthembu', 'phone': '0826666666', 'role': 'admin'},
        ]
      },
      '/api/v1/super/payouts': {'payouts': []},
      '/api/v1/super/settings': {'settings': {}, 'providersLive': {}},
      '/api/v1/super/finance': {'totals': {}},
      '/api/v1/super/organisers': {'organisers': []},
      '/api/v1/super/audit': {'entries': []},
      '/api/v1/mobile/crew/shifts': {
        'shifts': [
          {
            'id': 'b1',
            'role': 'sound',
            'shift': 'Sound check 17:30, doors 19:00 to 02:00',
            'status': 'booked',
            'rate': 1800,
            'eventTitle': 'Amapiano After Dark — Braamfontein',
            'venueName': 'Kitcheners',
            'venueAddress': '71 Juta St',
            'city': 'Johannesburg',
            'startDateTime': '2026-10-24T21:00:00+02:00',
            'organiser': 'Nomsa Live',
          }
        ]
      },
    };
