import 'package:flutter/material.dart';

import '../../logic/money.dart';
import '../../logic/staff_mode.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import 'create_event.dart';
import '../../scope.dart';
import 'crew_portal.dart';
import 'organiser_payouts.dart';
import 'organiser_tools.dart';
import 'staff_kit.dart';

/// Organiser home: my events (with in-app event creation) and the crew desk.
class OrganiserHome extends StatelessWidget {
  const OrganiserHome({super.key, this.preview, this.initialTab = 0});

  final Map<String, dynamic>? preview;
  final int initialTab;

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 5,
      initialIndex: initialTab,
      child: Column(
        children: [
          const TabBar(isScrollable: true, tabAlignment: TabAlignment.start, tabs: [
            Tab(text: 'My events'),
            Tab(text: 'Promos'),
            Tab(text: 'Briefs'),
            Tab(text: 'Crew'),
            Tab(text: 'Payouts'),
          ]),
          Expanded(
            child: TabBarView(children: [
              StaffLoader(
                path: '/api/v1/organizer/events',
                initial: preview,
                builder: (context, data, reload) {
                  final events = rowsOf(data, 'events');
                  return staffList([
                    EvtixButton(
                      key: const Key('create-event'),
                      label: 'Create event',
                      ember: true,
                      onPressed: () async {
                        final made = await Navigator.of(context).push<bool>(
                          MaterialPageRoute(builder: (_) => const CreateEventScreen()),
                        );
                        if (made == true) await reload();
                      },
                    ),
                    const SizedBox(height: 8),
                    GhostButton(
                      key: const Key('open-payouts'),
                      label: 'Payouts and statements',
                      onPressed: () => EvtixScope.of(context).openUrl(Uri.parse('$webBase/organizer/payouts')),
                    ),
                    const SizedBox(height: 14),
                    if (events.isEmpty) emptyNote('No events yet.'),
                    for (final e in events)
                      StaffRow(
                        title: '${e['title'] ?? 'Event'}',
                        subtitle: '${e['status'] ?? ''} · ${whenLabel(e['startDateTime']?.toString())} · ${e['venueName'] ?? ''}',
                        trailing: Icon(Icons.chevron_right, color: EvtixColors.gold),
                        onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
                          builder: (_) => OrganiserEventScreen(eventId: '${e['id']}', title: '${e['title'] ?? 'Event'}'),
                        )),
                      ),
                  ]);
                },
              ),
              const OrganiserPromos(),
              const OrganiserBriefs(),
              StaffLoader(
                path: '/api/v1/organizer/crew',
                builder: (context, data, reload) {
                  final bookings = rowsOf(data, 'bookings');
                  return staffList([
                    EvtixButton(
                      key: const Key('find-crew'),
                      label: 'Find crew by skill and distance',
                      onPressed: () async {
                        final api = EvtixScope.of(context).api;
                        final ev = rowsOf(await api.staffCall('GET', '/api/v1/organizer/events'), 'events');
                        if (!context.mounted) return;
                        await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => FindCrewScreen(events: ev)));
                        await reload();
                      },
                    ),
                    const SizedBox(height: 14),
                    const Kicker('Hire requests'),
                    const OrganiserHireRequests(),
                    const SizedBox(height: 14),
                    const Kicker('Booked crew and duties'),
                    const SizedBox(height: 10),
                    if (bookings.isEmpty) emptyNote('No crew booked yet. Find crew above or post a crew need.'),
                    for (final b in bookings)
                      StaffRow(
                        title: '${b['name'] ?? 'Crew'} · ${b['role'] ?? ''}',
                        subtitle: '${b['eventTitle'] ?? ''}\n${b['shift'] ?? ''} · ${b['status'] ?? ''}',
                      ),
                  ]);
                },
              ),
              const OrganiserPayouts(),
            ]),
          ),
        ],
      ),
    );
  }
}

/// One event: live sales, check-ins, door till, staff, crew, and quick edits.
class OrganiserEventScreen extends StatelessWidget {
  const OrganiserEventScreen({super.key, required this.eventId, required this.title, this.preview});

  final String eventId;
  final String title;
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: StaffLoader(
        path: '/api/v1/mobile/organiser/events/$eventId/summary',
        initial: preview,
        builder: (context, data, reload) {
          final tickets = data['tickets'] is Map ? Map<String, dynamic>.from(data['tickets'] as Map) : <String, dynamic>{};
          final sales = data['sales'] is Map ? Map<String, dynamic>.from(data['sales'] as Map) : <String, dynamic>{};
          final types = rowsOf(data, 'ticketTypes');
          final till = rowsOf(data, 'doorTill');
          final staff = rowsOf(data, 'staff');
          final crew = rowsOf(data, 'crew');
          return staffList([
            Row(children: [
              Expanded(
                child: EvtixButton(
                  key: const Key('open-live'),
                  label: 'Live door view',
                  onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
                    builder: (_) => EventLiveScreen(eventId: eventId, title: title),
                  )),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: GhostButton(
                  key: const Key('open-house'),
                  label: 'House tools',
                  onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
                    builder: (_) => EventHouseScreen(eventId: eventId, title: title),
                  )),
                ),
              ),
            ]),
            const SizedBox(height: 14),
            Row(children: [
              StatTile('Tickets issued', '${asNum(tickets['issued'])}'),
              StatTile('Checked in', '${asNum(tickets['checkedIn'])}', color: EvtixColors.success),
            ]),
            const SizedBox(height: 8),
            Row(children: [
              StatTile('Paid orders', '${asNum(sales['paidOrders'])}'),
              StatTile('Gross sales', rand(sales['gross']), color: EvtixColors.ember),
            ]),
            const SizedBox(height: 18),
            const Kicker('Ticket types'),
            const SizedBox(height: 8),
            for (final t in types)
              StaffRow(
                title: '${t['name']} · ${rand(t['price'])}',
                subtitle: '${asNum(t['sold'])} sold · ${asNum(t['available'])} left of ${asNum(t['quantity'])}',
                trailing: IconButton(
                  tooltip: 'Edit price and capacity',
                  icon: Icon(Icons.edit_outlined, color: EvtixColors.gold),
                  onPressed: () async {
                    final price = await askText(context, 'Price for ${t['name']}', label: 'Price (R)', initial: '${t['price']}');
                    if (price == null || !context.mounted) return;
                    final qty = await askText(context, 'Capacity for ${t['name']}', label: 'Tickets in total', initial: '${t['quantity']}');
                    if (qty == null || !context.mounted) return;
                    final ok = await staffAction(context, 'PUT', '/api/v1/mobile/organiser/events/$eventId/quick',
                        body: {
                          'ticketTypes': [
                            {'id': t['id'], 'price': price, 'quantity': qty}
                          ]
                        },
                        done: 'Ticket type updated');
                    if (ok) await reload();
                  },
                ),
              ),
            GhostButton(
              label: 'Edit description',
              onPressed: () async {
                final text = await askText(context, 'Event description', label: 'Description', initial: '${data['description'] ?? ''}');
                if (text == null || !context.mounted) return;
                final ok = await staffAction(context, 'PUT', '/api/v1/mobile/organiser/events/$eventId/quick',
                    body: {'description': text}, done: 'Description saved');
                if (ok) await reload();
              },
            ),
            const SizedBox(height: 18),
            const Kicker('Door till'),
            const SizedBox(height: 8),
            if (till.isEmpty) emptyNote('No door sales yet.'),
            for (final s in till) StaffRow(title: '${s['tender']}'.toUpperCase(), subtitle: '${asNum(s['count'])} sales · ${rand(s['amount'])}'),
            const SizedBox(height: 10),
            const Kicker('Door staff'),
            const SizedBox(height: 8),
            if (staff.isEmpty) emptyNote('No door staff added.'),
            for (final s in staff)
              StaffRow(title: '${s['name']} · ${s['role']}', subtitle: 'Gate ${s['gate'] ?? 'Main'} · ${asNum(s['scanCount'])} scans'),
            const SizedBox(height: 10),
            const Kicker('Crew on this event'),
            const SizedBox(height: 8),
            if (crew.isEmpty) emptyNote('No crew booked.'),
            for (final c in crew) StaffRow(title: '${c['name']} · ${c['role']}', subtitle: '${c['shift']} · ${c['status']}'),
          ]);
        },
      ),
    );
  }
}
