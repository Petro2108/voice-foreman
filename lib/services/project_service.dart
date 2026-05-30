import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/project.dart';
import 'auth_service.dart';
import 'team_service.dart';

class ProjectService {
  static final _supabase = Supabase.instance.client;

  static Future<List<Project>> getProjects() async {
    final teamId = await TeamService.getUserTeamId();
    if (teamId == null) return [];

    final results = await _supabase
        .from('projects')
        .select()
        .eq('team_id', teamId)
        .eq('archived', false)
        .order('created_at', ascending: false);

    return results.map((r) => Project.fromJson(r)).toList();
  }

  static Future<Project> createProject(String name) async {
    final userId = AuthService.currentUserId!;
    final teamId = await TeamService.getUserTeamId();
    if (teamId == null) throw Exception('Нет команды');

    final result = await _supabase
        .from('projects')
        .insert({
          'team_id': teamId,
          'name': name,
          'created_by': userId,
        })
        .select()
        .single();

    return Project.fromJson(result);
  }

  static Future<void> archiveProject(String projectId) async {
    await _supabase
        .from('projects')
        .update({'archived': true})
        .eq('id', projectId);
  }

  static Future<void> deleteProject(String projectId) async {
    await _supabase.from('prices').delete().eq('project_id', projectId);
    await _supabase.from('items').delete().eq('project_id', projectId);
    await _supabase.from('projects').update({'archived': true}).eq('id', projectId);
  }
}
