class Team {
  final String id;
  final String name;
  final String inviteCode;
  final DateTime createdAt;

  const Team({
    required this.id,
    required this.name,
    required this.inviteCode,
    required this.createdAt,
  });

  factory Team.fromJson(Map<String, dynamic> json) => Team(
    id: json['id'] as String,
    name: json['name'] as String,
    inviteCode: json['invite_code'] as String,
    createdAt: DateTime.parse(json['created_at'] as String),
  );
}

class TeamMember {
  final String id;
  final String teamId;
  final String userId;
  final String? displayName;

  const TeamMember({
    required this.id,
    required this.teamId,
    required this.userId,
    this.displayName,
  });

  factory TeamMember.fromJson(Map<String, dynamic> json) => TeamMember(
    id: json['id'] as String,
    teamId: json['team_id'] as String,
    userId: json['user_id'] as String,
    displayName: json['display_name'] as String?,
  );
}
