Map<String, dynamic> affiliateMe({String bank = 'verified', num available = 412.5, num inPayout = 0}) => {
      'code': 'LERATO7', 'status': 'active', 'sharePct': 30, 'clicks': 846, 'minPayout': 100,
      'orders': 37, 'tickets': 81, 'pending': 186.0, 'available': available, 'inPayout': inPayout, 'paid': 640.0,
      'events': [
        {'id': 'e1', 'title': 'Amapiano After Dark — Braamfontein', 'slug': 'amapiano-after-dark', 'orders': 22, 'tickets': 51, 'earned': 598.5},
        {'id': 'e2', 'title': 'Jazz on the Lawn', 'slug': 'jazz-on-the-lawn', 'orders': 15, 'tickets': 30, 'earned': 640.0},
      ],
      'payouts': [
        {'id': 'p1', 'amount': 640.0, 'status': 'paid', 'bankReference': 'FNB-88213', 'requestedAt': '2026-09-28T10:00:00+02:00'},
      ],
      'bank': bank == 'missing'
          ? {'status': 'missing'}
          : {'status': bank, 'bankName': 'capitec', 'accountType': 'savings', 'holder': 'L Dlamini', 'account': '•••• 4821'},
    };

Map<String, dynamic> affiliatesAdmin() => {
      'affiliates': [
        {'id': 'a1', 'name': 'Lerato Dlamini', 'phone': '0825555555', 'code': 'LERATO7', 'status': 'active', 'sharePct': 30, 'clicks': 846, 'orders': 37, 'earned': 1238.5, 'paid': 640.0, 'bankStatus': 'verified'},
        {'id': 'a2', 'name': 'Kagiso Molefe', 'phone': '0826666666', 'code': 'KAGI22', 'status': 'active', 'sharePct': 25, 'clicks': 120, 'orders': 4, 'earned': 96.0, 'paid': 0, 'bankStatus': 'pending_check'},
      ],
      'payouts': [
        {'id': 'p2', 'name': 'Lerato Dlamini', 'amount': 412.5, 'status': 'requested', 'lines': 14, 'bankStatus': 'verified'},
        {'id': 'p1', 'name': 'Lerato Dlamini', 'amount': 640.0, 'status': 'paid', 'lines': 23, 'bankStatus': 'verified', 'bankReference': 'FNB-88213'},
      ],
    };
