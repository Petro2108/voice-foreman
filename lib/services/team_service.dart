import 'dart:math';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/team.dart';
import 'auth_service.dart';

class TeamService {
  static final _supabase = Supabase.instance.client;

  static String _generateInviteCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    final rng = Random.secure();
    return List.generate(6, (_) => chars[rng.nextInt(chars.length)]).join();
  }

  static Future<String?> getUserTeamId() async {
    final userId = AuthService.currentUserId;
    if (userId == null) return null;

    final result = await _supabase
        .from('team_members')
        .select('team_id')
        .eq('user_id', userId)
        .maybeSingle();

    return result?['team_id'] as String?;
  }

  static Future<Team> createTeam(String name) async {
    final result = await _supabase.rpc(
      'create_team_for_user',
      params: {'team_name': name},
    );
    return Team.fromJson(result as Map<String, dynamic>);
  }

  static Future<Team> joinTeam(String inviteCode) async {
    final userId = AuthService.currentUserId!;

    final teamResult = await _supabase
        .from('teams')
        .select()
        .eq('invite_code', inviteCode.toUpperCase())
        .maybeSingle();

    if (teamResult == null) throw Exception('Команда не найдена');

    final team = Team.fromJson(teamResult);

    await _supabase.from('team_members').upsert({
      'team_id': team.id,
      'user_id': userId,
      'display_name': AuthService.displayName,
    });

    return team;
  }

  static Future<Team?> getUserTeam() async {
    final teamId = await getUserTeamId();
    if (teamId == null) return null;

    final result = await _supabase
        .from('teams')
        .select()
        .eq('id', teamId)
        .single();

    return Team.fromJson(result);
  }

  static Future<List<TeamMember>> getTeamMembers(String teamId) async {
    final results = await _supabase
        .from('team_members')
        .select()
        .eq('team_id', teamId);

    return results.map((r) => TeamMember.fromJson(r)).toList();
  }
}
