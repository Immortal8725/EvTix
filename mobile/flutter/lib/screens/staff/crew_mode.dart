import 'package:flutter/material.dart';

import '../../logic/money.dart';
import '../../logic/staff_mode.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import 'staff_kit.dart';

/// Crew home: my shifts and duties, event info, and check-in for my own shift.
class CrewHome extends StatelessWidget {
  const CrewHome({super.key, this.preview});

  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/mobile/crew/shifts',
      initial: preview,
      builder: (context, data, reload) {
        final shifts = rowsOf(data, 'shifts');
        return staffList([
          const Kicker('My shifts'),
          const SizedBox(height: 10),
          if (shifts.isEmpty) emptyNote('No shifts booked yet. Organisers book you from the crew roster.'),
          for (final s in shifts)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: EvtixCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${s['role']}'.toUpperCase(), style: const TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700)),
                    const SizedBox(height: 4),
                    Display('${s['eventTitle']}', size: 22),
                    const SizedBox(height: 6),
                    Text(whenLabel(s['startDateTime']?.toString())),
                    Text('${s['venueName']} · ${s['venueAddress']} · ${s['city']}'),
                    const SizedBox(height: 6),
                    Text('Duty: ${s['shift']}', style: const TextStyle(fontWeight: FontWeight.w600)),
                    Text('Organiser: ${s['organiser']} · Rate ${rand(s['rate'])}', style: const TextStyle(color: EvtixColors.paperMuted)),
                    const SizedBox(height: 10),
                    if ('${s['status']}' == 'booked')
                      EvtixButton(
                        label: 'Check in for this shift',
                        onPressed: () async {
                          final ok = await staffAction(context, 'POST', '/api/v1/mobile/crew/shifts/${s['id']}/check-in', done: 'Checked in');
                          if (ok) await reload();
                        },
                      )
                    else
                      MossBadge('${s['status']}'.replaceAll('_', ' ')),
                  ],
                ),
              ),
            ),
        ]);
      },
    );
  }
}
