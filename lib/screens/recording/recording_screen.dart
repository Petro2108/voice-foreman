import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../models/item.dart';
import '../../services/item_service.dart';
import '../../services/recording_service.dart';

enum RecordingState { idle, recording, processing, preview }

class RecordingScreen extends StatefulWidget {
  const RecordingScreen({super.key, required this.projectId});
  final String projectId;
  @override
  State<RecordingScreen> createState() => _RecordingScreenState();
}

class _RecordingScreenState extends State<RecordingScreen> {
  RecordingState _state = RecordingState.idle;
  List<ItemDraft> _previewItems = [];
  String? _error;

  @override
  void initState() {
    super.initState();
    _checkPermission();
  }

  Future<void> _checkPermission() async {
    final granted = await RecordingService.requestPermission();
    if (!granted && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Нет доступа к микрофону')),
      );
    }
  }

  Future<void> _startRecording() async {
    setState(() {
      _state = RecordingState.recording;
      _error = null;
    });
    await RecordingService.startRecording();
  }

  Future<void> _stopRecording() async {
    setState(() => _state = RecordingState.processing);
    try {
      final path = await RecordingService.stopRecording();
      if (path == null) throw Exception('Запись не удалась');

      final storagePath = await RecordingService.uploadAudio(path);

      final result = await Supabase.instance.client.functions.invoke(
        'process-audio',
        body: {'storagePath': storagePath, 'projectId': widget.projectId},
      );

      if (result.status != 200) {
        throw Exception('Ошибка обработки: ${result.data}');
      }

      final items = (result.data['items'] as List)
          .map((j) => ItemDraft.fromJson(j as Map<String, dynamic>))
          .toList();

      setState(() {
        _previewItems = items;
        _state = RecordingState.preview;
      });
    } catch (e) {
      setState(() {
        _error = e.toString();
        _state = RecordingState.idle;
      });
    }
  }

  Future<void> _confirmItems() async {
    await ItemService.addItems(_previewItems, widget.projectId);
    if (mounted) context.go('/projects/${widget.projectId}/items');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black87,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        foregroundColor: Colors.white,
        leading: IconButton(
          icon: const Icon(Icons.close),
          onPressed: () => context.pop(),
        ),
      ),
      body: switch (_state) {
        RecordingState.idle => _buildIdle(),
        RecordingState.recording => _buildRecording(),
        RecordingState.processing => _buildProcessing(),
        RecordingState.preview => _buildPreview(),
      },
    );
  }

  Widget _buildIdle() => Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            if (_error != null) ...[
              Text(_error!, style: const TextStyle(color: Colors.red)),
              const SizedBox(height: 16),
            ],
            const Text('Нажмите чтобы начать запись',
                style: TextStyle(color: Colors.white70)),
            const SizedBox(height: 32),
            GestureDetector(
              onTap: _startRecording,
              child: Container(
                width: 80,
                height: 80,
                decoration: const BoxDecoration(
                  color: Colors.red,
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.mic, color: Colors.white, size: 40),
              ),
            ),
          ],
        ),
      );

  Widget _buildRecording() => Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Text('Говорите...',
                style: TextStyle(color: Colors.white, fontSize: 20)),
            const SizedBox(height: 8),
            const Text(
                'Пример: "Купи десять мешков цемента и арматуру двенадцатку пятьдесят метров"',
                style: TextStyle(color: Colors.white54, fontSize: 12),
                textAlign: TextAlign.center),
            const SizedBox(height: 40),
            const _PulsingCircle(),
            const SizedBox(height: 40),
            GestureDetector(
              onTap: _stopRecording,
              child: Container(
                width: 80,
                height: 80,
                decoration: BoxDecoration(
                  color: Colors.white,
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.red, width: 4),
                ),
                child: const Icon(Icons.stop, color: Colors.red, size: 40),
              ),
            ),
            const SizedBox(height: 16),
            const Text('Нажмите стоп',
                style: TextStyle(color: Colors.white54)),
          ],
        ),
      );

  Widget _buildProcessing() => const Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            CircularProgressIndicator(color: Colors.white),
            SizedBox(height: 24),
            Text('Обрабатываю запись...',
                style: TextStyle(color: Colors.white70)),
          ],
        ),
      );

  Widget _buildPreview() => Scaffold(
        backgroundColor: Colors.white,
        appBar: AppBar(
          title: const Text('Распознанные позиции'),
          leading: IconButton(
            icon: const Icon(Icons.arrow_back),
            onPressed: () =>
                setState(() => _state = RecordingState.idle),
          ),
        ),
        body: Column(
          children: [
            Expanded(
              child: _previewItems.isEmpty
                  ? const Center(
                      child: Text(
                          'Ничего не распознано. Попробуйте ещё раз.'))
                  : ListView.builder(
                      itemCount: _previewItems.length,
                      itemBuilder: (ctx, i) {
                        final item = _previewItems[i];
                        return ListTile(
                          leading:
                              const Icon(Icons.check_circle_outline),
                          title: Text(item.name),
                          subtitle:
                              Text('${item.quantity} ${item.unit}'),
                        );
                      },
                    ),
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () => setState(() {
                        _state = RecordingState.idle;
                        _previewItems = [];
                      }),
                      child: const Text('Записать снова'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FilledButton(
                      onPressed:
                          _previewItems.isEmpty ? null : _confirmItems,
                      child: const Text('Добавить всё'),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      );
}

class _PulsingCircle extends StatefulWidget {
  const _PulsingCircle();
  @override
  State<_PulsingCircle> createState() => _PulsingCircleState();
}

class _PulsingCircleState extends State<_PulsingCircle>
    with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  late Animation<double> _animation;

  @override
  void initState() {
    super.initState();
    _controller =
        AnimationController(vsync: this, duration: const Duration(seconds: 1))
          ..repeat(reverse: true);
    _animation = Tween(begin: 40.0, end: 80.0).animate(_controller);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _animation,
        builder: (ctx, _) => Container(
          width: _animation.value,
          height: _animation.value,
          decoration: BoxDecoration(
            color: Colors.red.withValues(alpha: 0.6),
            shape: BoxShape.circle,
          ),
        ),
      );
}
