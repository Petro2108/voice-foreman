import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/item.dart';
import '../models/price.dart';
import 'webview_price_parser.dart';

class PriceService {
  static final _supabase = Supabase.instance.client;

  static Future<void> fetchPrices(String projectId) async {
    final itemsData = await _supabase
        .from('items')
        .select('id, name, unit')
        .eq('project_id', projectId);

    final items = (itemsData as List<dynamic>)
        .where((i) => ['шт', 'м'].contains((i['unit'] as String).toLowerCase()))
        .map((i) => i as Map<String, dynamic>)
        .toList();

    await Future.wait([
      // Bild — через Edge Function (серверная сторона, не блокируется)
      _supabase.functions
          .invoke('fetch-prices', body: {'projectId': projectId})
          .then((result) {
            if (result.status != 200) {
              throw Exception('Ошибка поиска цен Bild: ${result.data}');
            }
          }),
      // ОМА, КСК, 6 элемент — через WebView на устройстве
      if (items.isNotEmpty)
        WebViewPriceParser.fetchForProject(projectId, items),
    ]);
  }

  static Future<List<Price>> getPrices(String projectId) async {
    final results = await _supabase
        .from('prices')
        .select()
        .eq('project_id', projectId)
        .order('store');
    return results.map((r) => Price.fromJson(r)).toList();
  }

  static Future<List<Item>> getItems(String projectId) async {
    final results = await _supabase
        .from('items')
        .select()
        .eq('project_id', projectId)
        .order('added_at');
    return results.map((r) => Item.fromJson(r)).toList();
  }

  static List<String> getStores(List<Price> prices) {
    return prices.map((p) => p.store).toSet().toList()..sort();
  }

  static Price? findPrice(List<Price> prices, String itemId, String store) {
    try {
      return prices.firstWhere((p) => p.itemId == itemId && p.store == store);
    } catch (_) {
      return null;
    }
  }
}
