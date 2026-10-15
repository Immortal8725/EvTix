import 'package:flutter/material.dart';

import '../logic/safety.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import 'photos.dart';

/// Official post-event photos. Everyone can view; the organiser and the photographers hired for the event can add;
/// only the organiser can remove. The server enforces all of this; the flags here only decide what to show.
class EventGallery extends StatefulWidget {
  const EventGallery({super.key, required this.eventId, this.initial});
  final String eventId;
  final Map<String, dynamic>? initial;

  @override
  State<EventGallery> createState() => _EventGalleryState();
}

class _EventGalleryState extends State<EventGallery> {
  Map<String, dynamic>? _g;
  var _busy = false;
  var _started = false;

  @override
  void initState() {
    super.initState();
    _g = widget.initial;
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started || widget.initial != null) return;
    _started = true;
    _load();
  }

  String get _path => '/api/v1/events/${widget.eventId}/gallery';

  Future<void> _load() async {
    try {
      final g = await EvtixScope.of(context).api.staffCall('GET', _path);
      if (mounted) setState(() => _g = g);
    } catch (_) {}
  }

  void _say(String m) => ScaffoldMessenger.maybeOf(context)?.showSnackBar(SnackBar(content: Text(m)));

  Future<void> _add() async {
    final api = EvtixScope.of(context).api;
    final photo = await pickPhoto();
    if (photo == null) return;
    final problem = photoProblem(photo);
    if (problem != null) return _say(problem);
    setState(() => _busy = true);
    try {
      final g = await api.uploadPhoto(_path, photo.bytes, filename: photo.name);
      if (!mounted) return;
      setState(() => _g = g);
      _say('Photo added to the gallery');
    } catch (e) {
      _say(scrubCode(e.toString()));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _remove(String id) async {
    final api = EvtixScope.of(context).api;
    try {
      final g = await api.staffCall('DELETE', '$_path/$id');
      if (!mounted) return;
      setState(() => _g = g);
      _say('Photo removed');
    } catch (e) {
      _say(scrubCode(e.toString()));
    }
  }

  void _view(Map<String, dynamic> p, bool canRemove) {
    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.black,
        insetPadding: const EdgeInsets.all(12),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          InteractiveViewer(child: Image(image: netImage('${p['url']}'), fit: BoxFit.contain)),
          Padding(
            padding: const EdgeInsets.all(12),
            child: Row(children: [
              Expanded(
                child: Text([if ('${p['caption'] ?? ''}'.isNotEmpty) p['caption'], p['by'] ?? ''].join(' · '),
                    style: const TextStyle(color: Colors.white)),
              ),
              if (canRemove)
                TextButton(
                  key: const Key('gallery-remove'),
                  onPressed: () async {
                    final ok = await showDialog<bool>(
                      context: ctx,
                      builder: (c) => AlertDialog(
                        title: const Text('Remove this photo?'),
                        content: const Text('It comes off the event page for everyone.'),
                        actions: [
                          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Keep')),
                          TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Remove')),
                        ],
                      ),
                    );
                    if (ok == true && ctx.mounted) {
                      Navigator.pop(ctx);
                      await _remove('${p['id']}');
                    }
                  },
                  child: Text('Remove', style: TextStyle(color: EvtixColors.ember)),
                ),
              TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')),
            ]),
          ),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final g = _g;
    if (g == null) return const SizedBox.shrink();
    final photos = (g['photos'] as List? ?? const []).whereType<Map>().map((m) => Map<String, dynamic>.from(m)).toList();
    final canUpload = g['canUpload'] == true;
    final canRemove = g['canRemove'] == true;
    final open = g['open'] == true;
    if (photos.isEmpty && !canUpload) return const SizedBox.shrink();
    return Padding(
      key: const Key('event-gallery'),
      padding: const EdgeInsets.only(top: 18),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Expanded(child: Display('Event gallery', size: 24)),
          Text('${photos.length} ${photos.length == 1 ? 'photo' : 'photos'}', style: TextStyle(color: EvtixColors.paperMuted)),
        ]),
        const SizedBox(height: 4),
        const NoteText('Official photos from the organiser and the event photographers.'),
        const SizedBox(height: 10),
        if (canUpload)
          open
              ? EvtixButton(key: const Key('gallery-add'), label: _busy ? 'Uploading…' : 'Add photos to the gallery', busy: _busy, onPressed: _busy ? null : _add)
              : const NoteText('You can add photos once the event starts.'),
        if (canUpload) const SizedBox(height: 10),
        if (photos.isNotEmpty)
          GridView.count(
            crossAxisCount: 3,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 6,
            crossAxisSpacing: 6,
            children: [
              for (final p in photos)
                GestureDetector(
                  key: Key('gallery-${p['id']}'),
                  onTap: () => _view(p, canRemove),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(10),
                    child: Image(
                      image: netImage('${p['thumbUrl']}'),
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) => Container(color: EvtixColors.line),
                    ),
                  ),
                ),
            ],
          ),
      ]),
    );
  }
}
