class Price {
  final String id;
  final String itemId;
  final String projectId;
  final String store;
  final double? price;
  final String currency;
  final String? url;
  final bool available;
  final DateTime updatedAt;

  const Price({
    required this.id,
    required this.itemId,
    required this.projectId,
    required this.store,
    this.price,
    this.currency = 'BYN',
    this.url,
    this.available = true,
    required this.updatedAt,
  });

  factory Price.fromJson(Map<String, dynamic> json) => Price(
    id: json['id'] as String,
    itemId: json['item_id'] as String,
    projectId: json['project_id'] as String,
    store: json['store'] as String,
    price: json['price'] != null ? (json['price'] as num).toDouble() : null,
    currency: json['currency'] as String? ?? 'BYN',
    url: json['url'] as String?,
    available: json['available'] as bool? ?? true,
    updatedAt: DateTime.parse(json['updated_at'] as String),
  );
}
