import 'package:flutter/material.dart';

import '../../logic/money.dart';
import '../../logic/safety.dart';
import '../../logic/staff_mode.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';

/// Loads one staff endpoint and rebuilds with the result. Pull down to refresh.
class StaffLoader extends StatefulWidget {
  const StaffLoader({super.key, required this.path, required this.builder, this.initial});

  final String path;
  final Map<String, dynamic>? initial;
  final Widget Function(BuildContext context, Map<String, dynamic> data, Future<void> Function() reload) builder;

  @override
  State<StaffLoader> createState() => _StaffLoaderState();
}

class _StaffLoaderState extends State<StaffLoader> {
  Map<String, dynamic>? _data;
  String _error = '';

  @override
  void initState() {
    super.initState();
    _data = widget.initial;
    if (_data == null) WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    try {
      final data = await EvtixScope.of(context).api.staffCall('GET', widget.path);
      if (mounted) {
        setState(() {
          _data = data;
          _error = '';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = scrubCode(e.toString()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    if (data == null) {
      return Center(
        child: _error.isEmpty
            ? const CircularProgressIndicator(color: EvtixColors.gold)
            : Padding(padding: const EdgeInsets.all(20), child: NoteText(_error)),
      );
    }
    return RefreshIndicator(
      color: EvtixColors.gold,
      onRefresh: _load,
      child: widget.builder(context, data, _load),
    );
  }
}

class StatTile extends StatelessWidget {
  const StatTile(this.label, this.value, {super.key, this.color = EvtixColors.gold});

  final String label;
  final String value;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        margin: const EdgeInsets.only(right: 8),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: EvtixColors.card,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: EvtixColors.line),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(value, style: TextStyle(color: color, fontSize: 22, fontWeight: FontWeight.w700)),
            const SizedBox(height: 2),
            Text(label, style: const TextStyle(color: EvtixColors.paperMuted, fontSize: 12)),
          ],
        ),
      ),
    );
  }
}

String rand(Object? v) => money(asNum(v), 'ZAR');

ListView staffList(List<Widget> children) => ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
      children: children,
    );

Widget emptyNote(String text) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 24),
      child: Text(text, style: const TextStyle(color: EvtixColors.paperMuted)),
    );

/// Asks for a reason (or a value) and returns it, or null when cancelled.
Future<String?> askText(BuildContext context, String title, {String label = 'Reason', String initial = ''}) {
  final controller = TextEditingController(text: initial);
  return showDialog<String>(
    context: context,
    builder: (context) => AlertDialog(
      backgroundColor: EvtixColors.card,
      title: Text(title),
      content: TextField(controller: controller, decoration: InputDecoration(labelText: label), maxLines: null),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
        TextButton(onPressed: () => Navigator.pop(context, controller.text.trim()), child: const Text('Save')),
      ],
    ),
  );
}

/// Runs a staff write and shows the outcome. Returns true on success.
Future<bool> staffAction(BuildContext context, String method, String path, {Object? body, String done = 'Done'}) async {
  final messenger = ScaffoldMessenger.of(context);
  try {
    await EvtixScope.of(context).api.staffCall(method, path, body: body);
    messenger.showSnackBar(SnackBar(content: Text(done)));
    return true;
  } catch (e) {
    messenger.showSnackBar(SnackBar(content: Text(scrubCode(e.toString()))));
    return false;
  }
}

class StaffRow extends StatelessWidget {
  const StaffRow({super.key, required this.title, this.subtitle = '', this.trailing, this.onTap});

  final String title;
  final String subtitle;
  final Widget? trailing;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: EvtixCard(
        onTap: onTap,
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                  if (subtitle.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(subtitle, style: const TextStyle(color: EvtixColors.paperMuted)),
                  ],
                ],
              ),
            ),
            ?trailing,
          ],
        ),
      ),
    );
  }
}
