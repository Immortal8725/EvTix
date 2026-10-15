import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/crew.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/staff/crew_mode.dart';
import 'package:evtix_buyer/screens/staff/crew_portal.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';
import 'support/staff_samples.dart';

Future<void> pumpCrew(WidgetTester tester, Widget child) async {
  final session = Session(MemorySessionStore());
  await session.adopt('t', UserProfile(id: 'u', phone: '0', name: 'Thabo', role: 'crew'));
  await tester.pumpWidget(EvtixScope(
    api: FakeApi(staffData: staffSamples()),
    session: session,
    readLocation: () async => null,
    openUrl: (_) async => true,
    child: MaterialApp(theme: evtixTheme(), home: Scaffold(body: child)),
  ));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 100));
}

void main() {
  test('crew skills cover the event trades, with labels', () {
    for (final s in ['photographer', 'videographer', 'camera', 'dj', 'sound', 'lighting', 'security', 'bar', 'usher', 'mc', 'decor', 'makeup', 'medic']) {
      expect(crewSkills.containsKey(s), isTrue, reason: s);
    }
    expect(skillLabel('makeup'), 'Make-up');
  });

  test('profile checks: skills, PSIRA for security, company name', () {
    expect(crewProfileProblem(skills: [], psira: '', kind: 'individual', company: ''), isNotNull);
    expect(crewProfileProblem(skills: ['security'], psira: '', kind: 'individual', company: ''), contains('PSIRA'));
    expect(crewProfileProblem(skills: ['security'], psira: '1234567', kind: 'individual', company: ''), isNull);
    expect(crewProfileProblem(skills: ['dj'], psira: '', kind: 'company', company: ' '), isNotNull);
  });

  test('subtitle shows area and rounded distance, never coordinates', () {
    final s = crewSubtitle({'kind': 'company', 'teamSize': 12, 'area': 'Midrand', 'distanceKm': 13, 'lat': -25.99});
    expect(s, 'Company · team of 12 · Midrand · ~13 km away');
    expect(isImageLink('https://picsum.photos/id/1/400'), isTrue);
    expect(isImageLink('https://azantix.co.za/demo/mix'), isFalse);
  });

  testWidgets('crew sees hire requests; phone only on accepted ones', (tester) async {
    await pumpCrew(tester, const CrewHome(initialTab: 1));
    expect(find.text('Accept'), findsOneWidget);
    expect(find.textContaining('0837001001'), findsOneWidget);
    expect(find.textContaining('Warm-up set'), findsOneWidget);
  });

  testWidgets('crew profile tab shows the public card and portfolio', (tester) async {
    await pumpCrew(tester, const CrewHome(initialTab: 2));
    expect(find.text('Thabo Mokoena'), findsOneWidget);
    expect(find.text('DJ'), findsOneWidget);
    expect(find.text('Sunday mix, 60 min'), findsOneWidget);
  });

  testWidgets('organiser search lists crew without phone numbers', (tester) async {
    await pumpCrew(tester, const FindCrewScreen(events: [{'id': 'e1', 'title': 'Jazz on the Lawn'}]));
    expect(find.text('Ubuntu Shield Security'), findsOneWidget);
    expect(find.text('PSIRA registered'), findsOneWidget);
    expect(find.textContaining('2 more outside'), findsOneWidget);
    expect(find.textContaining('083'), findsNothing);
  });
}
