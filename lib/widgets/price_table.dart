import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../models/item.dart';
import '../models/price.dart';
import '../services/price_service.dart';

class PriceComparisonTable extends StatelessWidget {
  final List<Item> items;
  final List<Price> prices;
  final List<String> stores;

  const PriceComparisonTable({
    super.key,
    required this.items,
    required this.prices,
    required this.stores,
  });

  static const _pad = EdgeInsets.symmetric(horizontal: 12, vertical: 10);
  static const _headerStyle = TextStyle(fontWeight: FontWeight.bold);

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty || stores.isEmpty) {
      return const Center(child: Text('Нет данных о ценах'));
    }

    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: SingleChildScrollView(
        child: Table(
          defaultColumnWidth: const IntrinsicColumnWidth(),
          border: TableBorder(
            horizontalInside: BorderSide(color: Colors.grey.shade200),
          ),
          defaultVerticalAlignment: TableCellVerticalAlignment.middle,
          children: [
            _headerRow(),
            ...items.map(_dataRow),
          ],
        ),
      ),
    );
  }

  TableRow _headerRow() {
    return TableRow(
      decoration: BoxDecoration(color: Colors.grey[100]),
      children: [
        Padding(padding: _pad, child: const Text('Позиция', style: _headerStyle)),
        Padding(padding: _pad, child: const Text('Кол-во', style: _headerStyle)),
        ...stores.map((s) =>
            Padding(padding: _pad, child: Text(s, style: _headerStyle))),
      ],
    );
  }

  TableRow _dataRow(Item item) {
    final storeTotals = stores
        .map((s) {
          final p = PriceService.findPrice(prices, item.id, s)?.price;
          return p != null ? p * item.quantity : null;
        })
        .where((p) => p != null)
        .cast<double>()
        .toList();
    final minTotal = storeTotals.isEmpty
        ? null
        : storeTotals.reduce((a, b) => a < b ? a : b);

    return TableRow(
      children: [
        Padding(padding: _pad, child: Text(item.name, softWrap: false)),
        Padding(
            padding: _pad,
            child: Text('${_fmt(item.quantity)} ${item.unit}')),
        ...stores.map((s) => _priceCell(item, s, minTotal)),
      ],
    );
  }

  Widget _priceCell(Item item, String store, double? minTotal) {
    final price = PriceService.findPrice(prices, item.id, store);
    if (price == null) {
      return Padding(
          padding: _pad,
          child: const Text('—', style: TextStyle(color: Colors.grey)));
    }
    if (!price.available || price.price == null) {
      return Padding(
          padding: _pad,
          child: const Text('нет в наличии',
              style: TextStyle(color: Colors.grey, fontSize: 11)));
    }
    final unitPrice = price.price!;
    final total = unitPrice * item.quantity;
    final isMin = total == minTotal;
    final cell = Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Text(
          '${_fmt(total)} BYN',
          style: TextStyle(
            color: isMin ? Colors.green[700] : Colors.blue[700],
            fontWeight: isMin ? FontWeight.bold : FontWeight.w500,
            fontSize: 13,
            decoration: price.url != null ? TextDecoration.underline : null,
          ),
        ),
        Text('${_fmt(unitPrice)}/ед.',
            style: const TextStyle(fontSize: 10, color: Colors.grey)),
      ],
    );

    if (price.url == null) return Padding(padding: _pad, child: cell);

    return InkWell(
      onTap: () => launchUrl(Uri.parse(price.url!),
          mode: LaunchMode.externalApplication),
      child: Padding(padding: _pad, child: cell),
    );
  }

  String _fmt(double v) =>
      v == v.truncateToDouble() ? v.toInt().toString() : v.toStringAsFixed(2);
}
