import 'dart:io';
import 'package:path_provider/path_provider.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:record/record.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'auth_service.dart';

class RecordingService {
  static final _recorder = AudioRecorder();
  static final _supabase = Supabase.instance.client;

  static Future<bool> requestPermission() async {
    final status = await Permission.microphone.request();
    return status == PermissionStatus.granted;
  }

  static Future<String> startRecording() async {
    final dir = await getTemporaryDirectory();
    final path =
        '${dir.path}/recording_${DateTime.now().millisecondsSinceEpoch}.m4a';
    await _recorder.start(
      const RecordConfig(encoder: AudioEncoder.aacLc, sampleRate: 16000),
      path: path,
    );
    return path;
  }

  static Future<String?> stopRecording() async {
    return await _recorder.stop();
  }

  static Future<bool> isRecording() async {
    return await _recorder.isRecording();
  }

  static Future<String> uploadAudio(String localPath) async {
    final userId = AuthService.currentUserId!;
    final file = File(localPath);
    final fileName = localPath.split('/').last;
    final storagePath = '$userId/$fileName';

    await _supabase.storage.from('audio').upload(storagePath, file);
    return storagePath;
  }

  static void dispose() => _recorder.dispose();
}
