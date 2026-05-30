class Project {
  final String id;
  final String teamId;
  final String name;
  final String createdBy;
  final DateTime createdAt;
  final bool archived;
  int? activeItemCount;

  Project({
    required this.id,
    required this.teamId,
    required this.name,
    required this.createdBy,
    required this.createdAt,
    this.archived = false,
    this.activeItemCount,
  });

  factory Project.fromJson(Map<String, dynamic> json) => Project(
    id: json['id'] as String,
    teamId: json['team_id'] as String,
    name: json['name'] as String,
    createdBy: json['created_by'] as String,
    createdAt: DateTime.parse(json['created_at'] as String),
    archived: json['archived'] as bool? ?? false,
  );
}
