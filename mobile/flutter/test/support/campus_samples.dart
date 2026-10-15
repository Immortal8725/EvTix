Map<String, dynamic> societiesHome({bool verified = true}) => {
      'campus': verified ? 'UCT' : null,
      'verified': verified,
      'societies': verified
          ? [
              {'id': 's1', 'name': 'UCT Amapiano Society', 'slug': 'uct-amapiano-society', 'about': 'Dance nights and DJ workshops', 'members': 214, 'upcoming': 2, 'joined': true, 'lead': false},
              {'id': 's2', 'name': 'UCT Jazz Collective', 'slug': 'uct-jazz-collective', 'about': 'Sunday sessions on Jammie Plaza', 'members': 87, 'upcoming': 1, 'joined': false, 'lead': false},
              {'id': 's3', 'name': 'Debating Union', 'slug': 'uct-debating-union', 'members': 41, 'upcoming': 0, 'joined': false, 'lead': true},
            ]
          : <Object>[],
      'mine': verified
          ? [
              {'id': 's3', 'name': 'Debating Union', 'status': 'approved'},
              {'id': 's4', 'name': 'UCT Gospel Choir', 'status': 'pending'},
            ]
          : <Object>[],
    };

Map<String, dynamic> manageSociety() => {
      'id': 's3', 'name': 'Debating Union', 'campus': 'UCT', 'status': 'approved', 'members': 41, 'joinedLast30Days': 9,
      'events': [
        {'id': 'e1', 'title': 'Inter-varsity Debate Night', 'startDateTime': '2026-10-29T18:00:00+02:00', 'tickets': 64, 'memberTickets': 22},
      ],
      'hostable': [
        {'id': 'e2', 'title': 'Freshers Open Mic', 'startDateTime': '2026-11-12T19:00:00+02:00'},
      ],
    };

Map<String, dynamic> ambassadorMe({bool assigned = true}) => assigned
    ? {
        'code': 'SIPHO3333', 'assigned': true, 'campus': 'UCT', 'status': 'active',
        'verifiedStudents': 1840, 'studentsReferred': 63, 'ordersViaLink': 118, 'societiesApproved': 12, 'societiesPending': 2,
        'pending': [
          {'id': 's4', 'name': 'UCT Gospel Choir', 'about': 'Weekly rehearsals and a winter concert', 'createdAt': '2026-10-13T09:00:00+02:00', 'endorsed': false},
          {'id': 's5', 'name': 'Chess Club', 'createdAt': '2026-10-11T09:00:00+02:00', 'endorsed': true},
        ],
        'events': [
          {'id': 'e1', 'title': 'Inter-varsity Debate Night', 'slug': 'debate-night', 'startDateTime': '2026-10-29T18:00:00+02:00', 'society': 'Debating Union', 'tickets': 64},
        ],
      }
    : {'code': 'SIPHO3333', 'assigned': false};

Map<String, dynamic> societiesAdmin() => {
      'societies': [
        {'id': 's4', 'name': 'UCT Gospel Choir', 'campus': 'UCT', 'about': 'Weekly rehearsals', 'status': 'pending', 'endorsed': true, 'members': 1, 'lead': 'Nomsa Dube'},
        {'id': 's6', 'name': 'Wits Film Society', 'campus': 'Wits', 'status': 'pending', 'endorsed': false, 'members': 1, 'lead': 'Lerato M'},
      ],
    };

Map<String, dynamic> ambassadorsAdmin() => {
      'campuses': ['UCT', 'Wits', 'UJ'],
      'ambassadors': [
        {'id': 'a1', 'name': 'Sipho Ndlovu', 'phone': '0823333333', 'campus': 'UCT', 'status': 'active', 'studentsReferred': 63},
        {'id': 'a2', 'name': 'Kagiso Molefe', 'phone': '0826666666', 'campus': null, 'status': 'unassigned', 'studentsReferred': 0},
      ],
    };
