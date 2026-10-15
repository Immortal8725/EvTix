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
      '/api/v1/organizer/promos': {
        'promos': [
          {'id': 'p1', 'code': 'STUDENT15', 'discountType': 'percent', 'value': 15, 'eventId': 'e1', 'redemptionCount': 42, 'maxRedemptions': 100, 'active': true},
          {'id': 'p2', 'code': 'EARLYBIRD', 'discountType': 'fixed', 'value': 50, 'eventId': null, 'redemptionCount': 100, 'maxRedemptions': 100, 'active': false},
        ]
      },
      '/api/v1/organizer/events/e1/links': {
        'links': [
          {'id': 'l1', 'label': 'WhatsApp status', 'code': 'wa1', 'salesCount': 37, 'url': 'https://azantix.co.za/t/wa1'},
          {'id': 'l2', 'label': 'Instagram bio', 'code': 'ig1', 'salesCount': 12, 'url': 'https://azantix.co.za/t/ig1'},
        ]
      },
      '/api/v1/organizer/events/e1/live': {
        'title': 'Amapiano After Dark', 'scannedIn': 412, 'sold': 640, 'capacity': 800, 'occupancyPercent': 51,
        'heatmap': [{'name': 'Main', 'x': 50, 'y': 82, 'scans': 301}, {'name': 'VIP', 'x': 78, 'y': 28, 'scans': 111}],
        'timeline': [for (var i = 0; i < 16; i++) {'offsetMinutes': i * 15, 'scans': [4, 9, 15, 28, 44, 61, 70, 58, 41, 30, 22, 14, 9, 4, 2, 1][i]}],
        'recent': [
          {'id': 's1', 'result': 'valid', 'gate': 'Main', 'reason': '', 'at': '2026-10-24T22:41:00+02:00'},
          {'id': 's2', 'result': 'duplicate', 'gate': 'Main', 'reason': 'Scanned at 22:12', 'at': '2026-10-24T22:40:00+02:00'},
        ],
        'staff': [{'id': 'st1', 'phone': '0821234567', 'gate': 'Main', 'role': 'scanner', 'scanCount': 301}],
      },
      '/api/v1/events/e1': {
        'id': 'e1', 'title': 'Amapiano After Dark', 'queueEnabled': true, 'queueBatchSize': 50, 'queueBatchSeconds': 30,
        'queueStartsAt': '2026-10-20T12:00:00+02:00', 'sealHoursBefore': 6,
      },
      '/api/v1/events/e1/embed': {
        'slug': 'amapiano-after-dark', 'origins': ['https://kitcheners.co.za'],
        'iframe': '<iframe src="https://azantix.co.za/embed/amapiano-after-dark"></iframe>',
      },
      '/api/v1/jobs': {
        'jobs': [
          {'id': 'j1', 'title': 'Amapiano After Dark — PA + monitors', 'trade': 'sound', 'budget': 18000, 'bidCount': 2, 'status': 'open'},
          {'id': 'j2', 'title': 'Security for doors', 'trade': 'security', 'budget': 8000, 'bidCount': 0, 'status': 'open'},
        ]
      },
      '/api/v1/jobs/j1': {
        'id': 'j1', 'title': 'Amapiano After Dark — PA + monitors', 'trade': 'sound', 'budget': 18000, 'status': 'open', 'escrowAmount': 0,
        'description': 'Full stack, two delay speakers, generator-safe. Load-in 14:00.',
        'bids': [
          {'id': 'b1', 'vendor': 'Braam Sound Co-op', 'amount': 16500, 'note': 'Includes a tech and a spare mixer.', 'status': 'submitted'},
          {'id': 'b2', 'vendor': 'Jozi Sound & Light', 'amount': 17200, 'note': 'Line array, two engineers.', 'status': 'submitted'},
        ],
        'milestones': [],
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
      '/api/v1/vendor/me': {
        'profile': {'businessName': 'Braam Sound Co-op', 'trade': 'sound', 'area': 'Braamfontein', 'city': 'Johannesburg', 'verified': true},
        'openBriefs': 2, 'liveBids': 1, 'awarded': 1, 'escrowHeld': 5500, 'released': 5500,
      },
      '/api/v1/vendor/briefs': {
        'myTrade': 'sound',
        'briefs': [
          {'id': 'j1', 'title': 'Amapiano After Dark — PA + monitors', 'trade': 'sound', 'budget': 18000, 'organiser': 'Nomsa Live',
           'eventTitle': 'Amapiano After Dark', 'eventStart': '2026-11-02T20:00:00+02:00', 'bidCount': 3,
           'description': 'Full stack, two delay speakers, generator-safe. Load-in 14:00.', 'myBid': {'id': 'b1', 'amount': 16500, 'status': 'submitted'}},
          {'id': 'j2', 'title': '100 kVA silent generator', 'trade': 'power', 'budget': 9000, 'organiser': 'Nomsa Live',
           'eventTitle': 'Amapiano After Dark', 'eventStart': '2026-11-02T20:00:00+02:00', 'bidCount': 1,
           'description': 'Silent unit for the stage and food stalls, fuel for 10 hours.'},
        ]
      },
      '/api/v1/vendor/bids': {
        'bids': [
          {'id': 'b1', 'jobId': 'j1', 'title': 'Amapiano After Dark — PA + monitors', 'trade': 'sound', 'budget': 18000, 'amount': 16500,
           'note': 'Includes a tech for the night and a spare mixer.', 'status': 'submitted', 'jobStatus': 'open', 'bidCount': 3, 'editable': true},
          {'id': 'b2', 'jobId': 'j3', 'title': 'Stage monitors and choir mics', 'trade': 'sound', 'budget': 12000, 'amount': 11000,
           'note': 'Includes a monitor engineer.', 'status': 'awarded', 'jobStatus': 'awarded', 'bidCount': 2, 'editable': false},
        ]
      },
      '/api/v1/vendor/work': {
        'jobs': [
          {'id': 'j3', 'title': 'Stage monitors and choir mics', 'trade': 'sound', 'status': 'awarded', 'amount': 11000,
           'eventTitle': 'Soweto Gospel Experience', 'eventStart': '2026-11-08T16:00:00+02:00', 'venue': "Uncle Tom's Community Centre",
           'city': 'Soweto', 'organiser': 'Nomsa Live', 'organiserPhone': '0821111111',
           'milestones': [
             {'id': 'm1', 'title': 'Load-in', 'amount': 5500, 'status': 'released'},
             {'id': 'm2', 'title': 'Doors / show', 'amount': 5500, 'status': 'pending'},
           ]},
        ]
      },
      '/api/v1/crew/requests': {
        'requests': [
          {
            'id': 'h1', 'role': 'dj', 'shift': 'show', 'status': 'pending', 'rate': 2500,
            'eventTitle': 'Amapiano After Dark — Braamfontein', 'organiser': 'Nomsa Live', 'venue': 'Kitcheners',
            'eventStart': '2026-10-24T21:00:00+02:00', 'distanceKm': 4, 'message': 'Warm-up set 21:00 to 23:00',
          },
          {
            'id': 'h2', 'role': 'mc', 'shift': 'doors', 'status': 'accepted', 'rate': 1500,
            'eventTitle': 'Jazz on the Lawn', 'organiser': 'Nomsa Live', 'venue': 'Zoo Lake',
            'eventStart': '2026-11-07T15:00:00+02:00', 'distanceKm': 9, 'contactPhone': '0837001001',
          },
        ]
      },
      '/api/v1/crew/me/profile': {
        'id': 'c1', 'name': 'Thabo Mokoena', 'kind': 'individual', 'headline': 'Amapiano and deep house DJ, own decks',
        'roles': ['dj', 'mc'], 'area': 'Braamfontein', 'city': 'Johannesburg', 'travelKm': 60, 'dayRate': 2500,
        'bookedShifts': 7,
        'portfolio': [
          {'id': 'p1', 'kind': 'link', 'url': 'https://azantix.co.za/demo/mix-thabo', 'caption': 'Sunday mix, 60 min'},
        ],
      },
      '/api/v1/organizer/crew/requests': {
        'requests': [
          {'id': 'h2', 'crewName': 'Thabo Mokoena', 'role': 'mc', 'rate': 1500, 'eventTitle': 'Jazz on the Lawn', 'status': 'accepted', 'contactPhone': '0837002003'},
          {'id': 'h3', 'crewName': 'Ubuntu Shield Security', 'role': 'security', 'rate': 9000, 'eventTitle': 'Jazz on the Lawn', 'status': 'pending'},
        ]
      },
      '/api/v1/organizer/events/e1/crew/search': {
        'outOfRange': 2,
        'crew': [
          {'id': 'c2', 'name': 'Ubuntu Shield Security', 'kind': 'company', 'teamSize': 24, 'roles': ['security', 'usher'],
           'psiraRegistered': true, 'area': 'Midrand', 'distanceKm': 13, 'dayRate': 9000, 'bookedShifts': 31,
           'headline': 'PSIRA-registered guards, access control and crowd control'},
          {'id': 'c1', 'name': 'Thabo Mokoena', 'kind': 'individual', 'roles': ['dj', 'mc'], 'area': 'Braamfontein',
           'distanceKm': 4, 'dayRate': 2500, 'bookedShifts': 1, 'headline': 'Amapiano and deep house DJ, own decks'},
        ]
      },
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
