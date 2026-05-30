import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/item.dart';
import 'auth_service.dart';

class ItemService {
  static final _supabase = Supabase.instance.client;

  static Stream<List<Item>> watchItems(String projectId) {
    return _supabase
        .from('items')
        .stream(primaryKey: ['id'])
        .eq('project_id', projectId)
        .order('added_at')
        .map((rows) => rows.map(Item.fromJson).toList());
  }

  static Future<Item> addItem(ItemDraft draft, String projectId) async {
    final userId = AuthService.currentUserId!;
    final result = await _supabase
        .from('items')
        .insert(draft.toInsertJson(projectId, userId))
        .select()
        .single();
    return Item.fromJson(result);
  }

  static Future<void> addItems(List<ItemDraft> drafts, String projectId) async {
    final userId = AuthService.currentUserId!;
    await _supabase.from('items').insert(
      drafts.map((d) => d.toInsertJson(projectId, userId)).toList(),
    );
  }

  static Future<void> updateItem(String itemId,
      {String? name, double? quantity, String? unit, String? status}) async {
    final updates = <String, dynamic>{};
    if (name != null) updates['name'] = name;
    if (quantity != null) updates['quantity'] = quantity;
    if (unit != null) updates['unit'] = unit;
    if (status != null) updates['status'] = status;
    if (updates.isEmpty) return;

    await _supabase.from('items').update(updates).eq('id', itemId);
  }

  static Future<void> toggleStatus(Item item) async {
    final newStatus = item.isBought ? 'нужно купить' : 'куплено';
    await _supabase.from('items').update({'status': newStatus}).eq('id', item.id);
  }

  static Future<void> deleteItem(String itemId) async {
    await _supabase.from('items').delete().eq('id', itemId);
  }
}
