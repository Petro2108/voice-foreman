class Item {
  final String id;
  final String projectId;
  final String name;
  final double quantity;
  final String unit;
  final String status;
  final String? addedBy;
  final DateTime addedAt;

  const Item({
    required this.id,
    required this.projectId,
    required this.name,
    required this.quantity,
    required this.unit,
    required this.status,
    this.addedBy,
    required this.addedAt,
  });

  bool get isBought => status == 'куплено';

  Item copyWith({String? status}) => Item(
    id: id,
    projectId: projectId,
    name: name,
    quantity: quantity,
    unit: unit,
    status: status ?? this.status,
    addedBy: addedBy,
    addedAt: addedAt,
  );

  factory Item.fromJson(Map<String, dynamic> json) => Item(
    id: json['id'] as String,
    projectId: json['project_id'] as String,
    name: json['name'] as String,
    quantity: (json['quantity'] as num).toDouble(),
    unit: json['unit'] as String,
    status: json['status'] as String,
    addedBy: json['added_by'] as String?,
    addedAt: DateTime.parse(json['added_at'] as String),
  );

  Map<String, dynamic> toInsertJson() => {
    'project_id': projectId,
    'name': name,
    'quantity': quantity,
    'unit': unit,
    'status': status,
    'added_by': addedBy,
  };
}

class ItemDraft {
  final String name;
  final double quantity;
  final String unit;

  const ItemDraft({
    required this.name,
    required this.quantity,
    required this.unit,
  });

  factory ItemDraft.fromJson(Map<String, dynamic> json) => ItemDraft(
    name: json['name'] as String,
    quantity: (json['quantity'] as num).toDouble(),
    unit: json['unit'] as String? ?? 'шт',
  );

  Map<String, dynamic> toInsertJson(String projectId, String userId) => {
    'project_id': projectId,
    'name': name,
    'quantity': quantity,
    'unit': unit,
    'added_by': userId,
  };
}
