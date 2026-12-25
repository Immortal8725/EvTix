import 'package:flutter/material.dart';

import '../logic/capabilities.dart';
import '../logic/safety.dart';
import '../scope.dart';
import 'staff/staff_shell.dart';

/// Opens a tool (Organiser Dashboard, Admin & BI, crew, vendor...) from Account.
/// If the current token is on another role the number holds, it is moved quietly first,
/// because the server authorises the role carried by the token. No role picker is shown.
class ToolScreen extends StatefulWidget {
  const ToolScreen({super.key, required this.tool});
  final ToolAction tool;

  @override
  State<ToolScreen> createState() => _ToolScreenState();
}

class _ToolScreenState extends State<ToolScreen> {
  var _ready = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _prepare());
  }

  Future<void> _prepare() async {
    final scope = EvtixScope.of(context);
    final target = roleToActivate(scope.session.user, widget.tool);
    if (target != null) {
      try {
        final r = await scope.api.switchRole(target);
        await scope.session.adoptResult(r);
      } catch (e) {
        if (mounted) setState(() => _error = scrubCode(e.toString()));
      }
    }
    if (mounted) setState(() => _ready = true);
  }

  @override
  Widget build(BuildContext context) {
    if (!_ready) {
      return Scaffold(
        appBar: AppBar(title: Text(widget.tool.label)),
        body: const Center(child: CircularProgressIndicator()),
      );
    }
    if (_error != null) {
      return Scaffold(
        appBar: AppBar(title: Text(widget.tool.label)),
        body: Center(child: Padding(padding: const EdgeInsets.all(24), child: Text(_error!))),
      );
    }
    return StaffShell(mode: widget.tool.mode);
  }
}

/// Pushes [tool] on top of the everyday app, so Back returns to the same Azantix account.
Future<void> openTool(BuildContext context, ToolAction tool) =>
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => ToolScreen(tool: tool)));
