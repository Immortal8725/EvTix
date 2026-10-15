import 'package:flutter/material.dart';

import '../../logic/crew.dart';
import '../../logic/money.dart';
import '../../logic/safety.dart';
import '../../logic/staff_mode.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import '../../widgets/photos.dart';
import 'staff_kit.dart';

/// A crew card as organisers see it: approximate area and rounded distance only, no contact details.
class CrewTile extends StatelessWidget {
  const CrewTile({super.key, required this.crew, this.action});

  final Map<String, dynamic> crew;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final skills = stringList(crew['roles']);
    final pics = rowsOf(crew, 'portfolio').where((p) => isImageLink('${p['url']}')).take(3).toList();
    final shifts = (crew['bookedShifts'] as num?)?.toInt() ?? 0;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: EvtixCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(child: Display('${crew['name']}', size: 20)),
            if (crew['dayRate'] != null) Text('${rand(crew['dayRate'])}/day', style: const TextStyle(fontWeight: FontWeight.w700)),
          ]),
          const SizedBox(height: 2),
          Text(crewSubtitle(crew), style: TextStyle(color: EvtixColors.paperMuted)),
          if (crew['headline'] != null) ...[const SizedBox(height: 6), Text('${crew['headline']}')],
          const SizedBox(height: 8),
          Wrap(spacing: 6, runSpacing: 6, children: [
            for (final s in skills) _Chip(skillLabel(s)),
            if (crew['psiraRegistered'] == true) const MossBadge('PSIRA registered'),
            if (shifts > 0) _Chip('$shifts shift${shifts == 1 ? '' : 's'} on Azantix', muted: true),
          ]),
          if (pics.isNotEmpty) ...[
            const SizedBox(height: 10),
            Row(children: [
              for (final p in pics)
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(10),
                      child: AspectRatio(
                        aspectRatio: 4 / 3,
                        child: Image(image: netImage('${p['url']}'),
                            fit: BoxFit.cover, errorBuilder: (_, _, _) => Container(color: EvtixColors.card)),
                      ),
                    ),
                  ),
                ),
            ]),
          ],
          if (action != null) ...[const SizedBox(height: 10), action!],
        ]),
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip(this.text, {this.muted = false});
  final String text;
  final bool muted;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(
          color: muted ? EvtixColors.card : EvtixColors.gold.withValues(alpha: 0.15),
          borderRadius: BorderRadius.circular(20),
        ),
        child: Text(text, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: muted ? EvtixColors.paperMuted : EvtixColors.gold)),
      );
}

/// Crew: hire requests from organisers. Accepting books the shift and reveals the organiser's number.
class CrewRequests extends StatelessWidget {
  const CrewRequests({super.key, this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/crew/requests',
      initial: preview,
      builder: (context, d, reload) {
        final rows = rowsOf(d, 'requests');
        return staffList([
          const Kicker('Hire requests'),
          const SizedBox(height: 10),
          if (rows.isEmpty) emptyNote('No requests yet. Organisers find you by skill and distance.'),
          for (final r in rows)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: EvtixCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${skillLabel('${r['role']}')} · ${skillLabel('${r['shift']}')}'.toUpperCase(),
                      style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 4),
                  Display('${r['eventTitle']}', size: 20),
                  const SizedBox(height: 4),
                  Text('${r['organiser']} · ${rand(r['rate'])}'),
                  Text('${whenLabel(r['eventStart']?.toString())}${r['venue'] != null ? ' · ${r['venue']}' : ''}'
                      '${r['distanceKm'] != null ? ' · ~${r['distanceKm']} km from you' : ''}',
                      style: TextStyle(color: EvtixColors.paperMuted)),
                  if ((r['message'] ?? '').toString().isNotEmpty) ...[const SizedBox(height: 6), Text('“${r['message']}”')],
                  if (r['contactPhone'] != null) ...[
                    const SizedBox(height: 6),
                    Text("Organiser's number: ${r['contactPhone']}", style: const TextStyle(fontWeight: FontWeight.w700)),
                  ],
                  const SizedBox(height: 10),
                  if ('${r['status']}' == 'pending')
                    Row(children: [
                      Expanded(
                        child: EvtixButton(
                          key: Key('accept-${r['id']}'),
                          label: 'Accept',
                          onPressed: () async {
                            if (await staffAction(context, 'POST', '/api/v1/crew/requests/${r['id']}/accept',
                                done: "Accepted. It's on your shifts now.")) {
                              await reload();
                            }
                          },
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: EvtixButton(
                          label: 'Decline',
                          ember: true,
                          onPressed: () async {
                            final reason = await askText(context, 'Decline this request?', label: 'Reason (optional)');
                            if (reason == null || !context.mounted) return;
                            if (await staffAction(context, 'POST', '/api/v1/crew/requests/${r['id']}/decline',
                                body: {'reason': reason}, done: 'Declined')) {
                              await reload();
                            }
                          },
                        ),
                      ),
                    ])
                  else
                    MossBadge('${r['status']}'),
                ]),
              ),
            ),
        ]);
      },
    );
  }
}

/// Crew: my profile as organisers see it, with a quick editor and portfolio links.
class CrewProfileTab extends StatelessWidget {
  const CrewProfileTab({super.key, this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/crew/me/profile',
      initial: preview,
      builder: (context, d, reload) {
        final items = rowsOf(d, 'portfolio');
        final wants = stringList(d['roles']).any(portfolioSkills.contains);
        return staffList([
          const Kicker('How organisers see you'),
          const SizedBox(height: 10),
          CrewTile(crew: d),
          EvtixButton(
            key: const Key('edit-crew-profile'),
            label: 'Edit profile',
            onPressed: () async {
              final saved = await showModalBottomSheet<bool>(
                context: context,
                isScrollControlled: true,
                backgroundColor: EvtixColors.card,
                builder: (_) => CrewProfileForm(profile: d),
              );
              if (saved == true) await reload();
            },
          ),
          const SizedBox(height: 18),
          const Kicker('Portfolio'),
          const SizedBox(height: 6),
          Text(wants ? 'Photo, video, camera and DJ crew get hired faster with examples.' : 'Optional: add links to past work.',
              style: TextStyle(color: EvtixColors.paperMuted)),
          const SizedBox(height: 8),
          for (final p in items)
            StaffRow(
              title: '${p['caption'] ?? p['kind']}',
              subtitle: '${p['url']}',
              trailing: IconButton(
                icon: Icon(Icons.delete_outline, color: EvtixColors.ember),
                onPressed: () async {
                  if (await staffAction(context, 'DELETE', '/api/v1/crew/me/portfolio/${p['id']}', done: 'Removed')) await reload();
                },
              ),
            ),
          EvtixButton(
            key: const Key('portfolio-upload'),
            label: 'Upload a photo',
            onPressed: () async {
              final photo = await pickPhoto();
              if (photo == null || !context.mounted) return;
              final problem = photoProblem(photo);
              final messenger = ScaffoldMessenger.maybeOf(context);
              if (problem != null) {
                messenger?.showSnackBar(SnackBar(content: Text(problem)));
                return;
              }
              try {
                await EvtixScope.of(context).api.uploadPhoto('/api/v1/crew/me/portfolio/photo', photo.bytes, filename: photo.name);
                messenger?.showSnackBar(const SnackBar(content: Text('Added to your portfolio')));
                await reload();
              } catch (e) {
                messenger?.showSnackBar(SnackBar(content: Text(scrubCode(e.toString()))));
              }
            },
          ),
          const SizedBox(height: 8),
          EvtixButton(
            label: 'Add a link',
            ember: true,
            onPressed: () async {
              final url = await askText(context, 'Add to portfolio', label: 'https:// link to a photo, video or mix');
              if (url == null || url.isEmpty || !context.mounted) return;
              final kind = isImageLink(url) ? 'photo' : 'link';
              if (await staffAction(context, 'POST', '/api/v1/crew/me/portfolio', body: {'kind': kind, 'url': url}, done: 'Added')) {
                await reload();
              }
            },
          ),
        ]);
      },
    );
  }
}

class CrewProfileForm extends StatefulWidget {
  const CrewProfileForm({super.key, required this.profile});
  final Map<String, dynamic> profile;

  @override
  State<CrewProfileForm> createState() => _CrewProfileFormState();
}

class _CrewProfileFormState extends State<CrewProfileForm> {
  late String _kind = '${widget.profile['kind'] ?? 'individual'}';
  late final Set<String> _skills = stringList(widget.profile['roles']).toSet();
  late final _company = TextEditingController(text: '${widget.profile['companyName'] ?? ''}');
  late final _headline = TextEditingController(text: '${widget.profile['headline'] ?? ''}');
  late final _psira = TextEditingController(text: '${widget.profile['psiraNumber'] ?? ''}');
  late final _rate = TextEditingController(text: widget.profile['dayRate'] == null ? '' : '${widget.profile['dayRate']}');
  late String? _area = crewAreas.any((a) => a.name == widget.profile['area']) ? '${widget.profile['area']}' : null;
  late int _travel = (widget.profile['travelKm'] as num?)?.toInt() ?? 40;
  String _note = '';
  bool _busy = false;

  Future<void> _save() async {
    final problem = crewProfileProblem(skills: _skills.toList(), psira: _psira.text, kind: _kind, company: _company.text);
    if (problem != null) return setState(() => _note = problem);
    final area = crewAreas.where((a) => a.name == _area).firstOrNull;
    setState(() => _busy = true);
    try {
      await EvtixScope.of(context).api.staffCall('PUT', '/api/v1/crew/me/profile', body: {
        'kind': _kind,
        'companyName': _company.text,
        'headline': _headline.text,
        'roles': _skills.toList(),
        'psiraNumber': _psira.text,
        'dayRate': _rate.text,
        'travelKm': _travel,
        if (area != null) ...{'area': area.name, 'city': area.city, 'lat': area.lat, 'lng': area.lng},
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      setState(() {
        _note = scrubCode(e.toString());
        _busy = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    const travelOptions = [10, 25, 40, 60, 80, 100, 150, 200, 500];
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 20, 20, 20 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          Text('Crew profile', style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 10),
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'individual', label: Text('Individual')),
              ButtonSegment(value: 'company', label: Text('Company')),
            ],
            selected: {_kind},
            onSelectionChanged: (s) => setState(() => _kind = s.first),
          ),
          if (_kind == 'company') TextField(controller: _company, decoration: const InputDecoration(labelText: 'Company name')),
          TextField(controller: _headline, maxLength: 140, decoration: const InputDecoration(labelText: 'Headline')),
          const SizedBox(height: 4),
          Wrap(spacing: 6, runSpacing: 6, children: [
            for (final e in crewSkills.entries)
              FilterChip(
                label: Text(e.value),
                selected: _skills.contains(e.key),
                onSelected: (on) => setState(() => on ? _skills.add(e.key) : _skills.remove(e.key)),
              ),
          ]),
          if (_skills.contains('security'))
            TextField(controller: _psira, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'PSIRA registration number')),
          const SizedBox(height: 8),
          DropdownButtonFormField<String>(
            isExpanded: true,
            initialValue: _area,
            decoration: const InputDecoration(labelText: 'Base area (organisers only see this name)'),
            items: [for (final a in crewAreas) DropdownMenuItem(value: a.name, child: Text('${a.name}, ${a.city}'))],
            onChanged: (v) => setState(() => _area = v),
          ),
          DropdownButtonFormField<int>(
            isExpanded: true,
            initialValue: travelOptions.contains(_travel) ? _travel : 40,
            decoration: const InputDecoration(labelText: "I'll travel up to"),
            items: [for (final k in travelOptions) DropdownMenuItem(value: k, child: Text('$k km'))],
            onChanged: (v) => setState(() => _travel = v ?? 40),
          ),
          TextField(controller: _rate, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Day rate (R)')),
          if (_note.isNotEmpty) ...[const SizedBox(height: 8), NoteText(_note)],
          const SizedBox(height: 14),
          EvtixButton(key: const Key('save-crew-profile'), label: _busy ? 'Saving…' : 'Save profile', onPressed: _busy ? null : _save),
        ]),
      ),
    );
  }
}

/// Organiser: find crew by skill and distance from one of my events, then send a hire request.
class FindCrewScreen extends StatefulWidget {
  const FindCrewScreen({super.key, required this.events, this.preview});
  final List<Map<String, dynamic>> events;
  final Map<String, dynamic>? preview;

  @override
  State<FindCrewScreen> createState() => _FindCrewScreenState();
}

class _FindCrewScreenState extends State<FindCrewScreen> {
  late String? _event = widget.events.isEmpty ? null : '${widget.events.first['id']}';
  String _skill = '';
  int _km = 50;

  String get _path => '/api/v1/organizer/events/$_event/crew/search?maxKm=$_km${_skill.isEmpty ? '' : '&role=$_skill'}';

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Find crew')),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
          child: Column(children: [
            DropdownButtonFormField<String>(
              isExpanded: true,
              initialValue: _event,
              decoration: const InputDecoration(labelText: 'Event'),
              items: [
                for (final e in widget.events) DropdownMenuItem(value: '${e['id']}', child: Text('${e['title']}', overflow: TextOverflow.ellipsis)),
              ],
              onChanged: (v) => setState(() => _event = v),
            ),
            Row(children: [
              Expanded(
                child: DropdownButtonFormField<String>(
                  isExpanded: true,
                  initialValue: _skill,
                  decoration: const InputDecoration(labelText: 'Skill'),
                  items: [
                    const DropdownMenuItem(value: '', child: Text('All skills')),
                    for (final e in crewSkills.entries) DropdownMenuItem(value: e.key, child: Text(e.value)),
                  ],
                  onChanged: (v) => setState(() => _skill = v ?? ''),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: DropdownButtonFormField<int>(
                  isExpanded: true,
                  initialValue: _km,
                  decoration: const InputDecoration(labelText: 'Within'),
                  items: [for (final k in const [10, 25, 50, 100, 200]) DropdownMenuItem(value: k, child: Text('$k km'))],
                  onChanged: (v) => setState(() => _km = v ?? 50),
                ),
              ),
            ]),
          ]),
        ),
        const SizedBox(height: 8),
        Expanded(
          child: _event == null
              ? emptyNote('Create an event first.')
              : StaffLoader(
                  key: ValueKey(_path),
                  path: _path,
                  initial: widget.preview,
                  builder: (context, d, reload) {
                    final crew = rowsOf(d, 'crew');
                    final out = (d['outOfRange'] as num?)?.toInt() ?? 0;
                    return staffList([
                      Text('${crew.length} crew found${out > 0 ? ' · $out more outside this distance' : ''}',
                          style: TextStyle(color: EvtixColors.paperMuted)),
                      const SizedBox(height: 10),
                      for (final c in crew)
                        CrewTile(
                          crew: c,
                          action: EvtixButton(
                            label: 'Request to hire',
                            onPressed: () => _request(context, c),
                          ),
                        ),
                    ]);
                  },
                ),
        ),
      ]),
    );
  }

  Future<void> _request(BuildContext context, Map<String, dynamic> c) async {
    final skills = stringList(c['roles']);
    String role = skills.first;
    String shift = 'show';
    final rate = TextEditingController(text: c['dayRate'] == null ? '' : '${(c['dayRate'] as num).round()}');
    final msg = TextEditingController();
    final send = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => AlertDialog(
          backgroundColor: EvtixColors.card,
          title: Text('Hire ${c['name']}'),
          content: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: role,
                decoration: const InputDecoration(labelText: 'Skill'),
                items: [for (final s in skills) DropdownMenuItem(value: s, child: Text(skillLabel(s)))],
                onChanged: (v) => set(() => role = v ?? role),
              ),
              DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: shift,
                decoration: const InputDecoration(labelText: 'Shift'),
                items: [for (final e in crewShifts.entries) DropdownMenuItem(value: e.key, child: Text(e.value))],
                onChanged: (v) => set(() => shift = v ?? shift),
              ),
              TextField(controller: rate, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Rate (R)')),
              TextField(controller: msg, decoration: const InputDecoration(labelText: 'Message (times, what to bring)')),
            ]),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Send request')),
          ],
        ),
      ),
    );
    if (send != true || !context.mounted) return;
    await staffAction(context, 'POST', '/api/v1/organizer/events/$_event/crew/requests',
        body: {'crewId': c['id'], 'role': role, 'shift': shift, 'rate': rate.text, 'message': msg.text},
        done: "Request sent. You'll get their number when they accept.");
  }
}

/// Organiser: my hire requests and their status; numbers appear once accepted.
class OrganiserHireRequests extends StatelessWidget {
  const OrganiserHireRequests({super.key});

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/organizer/crew/requests',
      builder: (context, d, reload) {
        final rows = rowsOf(d, 'requests');
        return Column(children: [
          for (final r in rows)
            StaffRow(
              title: '${r['crewName']} · ${skillLabel('${r['role']}')} · ${rand(r['rate'])}',
              subtitle: '${r['eventTitle']} · ${r['status']}${r['contactPhone'] != null ? '\nCall or WhatsApp ${r['contactPhone']}' : ''}',
            ),
        ]);
      },
    );
  }
}
