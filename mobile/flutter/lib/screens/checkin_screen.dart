import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../api/attendance_models.dart';
import '../logic/attendance.dart';
import '../logic/safety.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import 'student_profile_screen.dart';

/// Sign the register. Opened from an NFC sticker / venue QR link (with [link]) or from the scan button
/// (camera reads the rotating screen QR). Location is read only now, only after asking, and never blocks.
class CheckInScreen extends StatefulWidget {
  const CheckInScreen({super.key, this.link, this.scanner});

  final CheckInLink? link;

  /// Test hook: replaces the camera.
  final Widget Function(ValueChanged<String> onCode)? scanner;

  @override
  State<CheckInScreen> createState() => _CheckInScreenState();
}

class _CheckInScreenState extends State<CheckInScreen> {
  CheckInResult? _result;
  var _error = '';
  var _busy = false;
  var _started = false;
  var _handled = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (widget.link != null) WidgetsBinding.instance.addPostFrameCallback((_) => _submit(widget.link!));
  }

  void _onCode(String raw) {
    if (_handled || _busy) return;
    final link = parseCheckInLink(raw);
    if (link == null) {
      setState(() => _error = 'That QR isn\'t an Azantix register code. Scan the code on the screen.');
      return;
    }
    _handled = true;
    _submit(link);
  }

  Future<bool> _askLocation() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Share your location this once?'),
        content: const Text(
            'It\'s read only now to confirm you\'re at the venue. It never blocks you, and the exact point is deleted after 30 days.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Skip')),
          TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Share')),
        ],
      ),
    );
    return yes == true;
  }

  Future<void> _submit(CheckInLink link) async {
    final scope = EvtixScope.of(context);
    if (!scope.session.signedIn) {
      await Navigator.of(context).pushNamed(Routes.signIn);
      if (!mounted || !EvtixScope.of(context).session.signedIn) {
        _handled = false;
        return;
      }
    }
    if (!mounted) return;
    final share = await _askLocation();
    if (!mounted) return;
    setState(() {
      _busy = true;
      _error = '';
    });
    try {
      final fix = share ? await scope.readLocation() : null;
      final r = await scope.api.selfCheckIn(link.eventId, code: link.code, tag: link.tag, lat: fix?.lat, lng: fix?.lng);
      if (mounted) setState(() => _result = r);
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = checkInMessage(scrubCode(e.toString()));
          _handled = false;
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final r = _result;
    return Scaffold(
      appBar: AppBar(title: const Text('Sign the register')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          if (r != null)
            EvtixCard(
              child: Column(
                key: const Key('checkin-done'),
                children: [
                  Display(r.alreadyIn ? 'Already on the register' : "You're in ✔", size: 30),
                  const SizedBox(height: 6),
                  Text(r.event),
                  if (r.at.isNotEmpty)
                    Text(TimeOfDay.fromDateTime(DateTime.tryParse(r.at)?.toLocal() ?? DateTime.now()).format(context),
                        style: TextStyle(color: EvtixColors.paperMuted)),
                  if (r.flagged)
                    Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Text('Your location looked far from the venue, so the organiser may double-check it.',
                          style: TextStyle(color: EvtixColors.ember, fontSize: 13)),
                    ),
                ],
              ),
            )
          else if (_busy)
            const EvtixCard(child: Text('Marking you present…'))
          else if (widget.link == null) ...[
            Text('Point your camera at the code on the screen. It changes every 15 seconds, so scan it straight away.',
                style: TextStyle(color: EvtixColors.paperMuted)),
            const SizedBox(height: 12),
            ClipRRect(
              borderRadius: BorderRadius.circular(16),
              child: SizedBox(
                height: 320,
                child: widget.scanner?.call(_onCode) ??
                    MobileScanner(
                      onDetect: (capture) {
                        for (final b in capture.barcodes) {
                          final v = b.rawValue;
                          if (v != null && v.isNotEmpty) {
                            _onCode(v);
                            break;
                          }
                        }
                      },
                    ),
              ),
            ),
            const SizedBox(height: 10),
            Text('Got an NFC sticker at the door? Just tap your phone on it.', style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13)),
          ],
          if (_error.isNotEmpty) ...[
            const SizedBox(height: 12),
            NoteText(_error),
            if (_error.contains('students only'))
              GhostButton(
                label: 'My student details',
                onPressed: () => Navigator.of(context).push(MaterialPageRoute<bool>(builder: (_) => const StudentProfileScreen())),
              ),
          ],
        ],
      ),
    );
  }
}
