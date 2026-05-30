import 'package:flutter/material.dart';
import 'package:printing/printing.dart';
import '../../models/item.dart';
import '../../models/price.dart';
import '../../services/pdf_service.dart';
import '../../services/price_service.dart';
import '../../widgets/price_table.dart';

class PricesScreen extends StatefulWidget {
  const PricesScreen({super.key, required this.projectId});
  final String projectId;
  @override
  State<PricesScreen> createState() => _PricesScreenState();
}

class _PricesScreenState extends State<PricesScreen> {
  List<Item> _items = [];
  List<Price> _prices = [];
  List<String> _stores = [];
  bool _loading = false;
  bool _fetching = false;
  bool _savingPdf = false;
  DateTime? _lastUpdated;

  @override
  void initState() {
    super.initState();
    _loadExistingPrices();
  }

  Future<void> _loadExistingPrices() async {
    setState(() => _loading = true);
    final items = await PriceService.getItems(widget.projectId);
    final prices = await PriceService.getPrices(widget.projectId);
    final stores = PriceService.getStores(prices);
    final updated = prices.isEmpty
        ? null
        : prices
            .map((p) => p.updatedAt)
            .reduce((a, b) => a.isAfter(b) ? a : b);
    if (mounted) {
      setState(() {
        _items = items;
        _prices = prices;
        _stores = stores;
        _lastUpdated = updated;
        _loading = false;
      });
    }
  }

  Future<void> _fetchPrices() async {
    setState(() => _fetching = true);
    try {
      await PriceService.fetchPrices(widget.projectId);
      await _loadExistingPrices();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Цены обновлены')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Ошибка: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _fetching = false);
    }
  }

  Future<void> _savePdf() async {
    setState(() => _savingPdf = true);
    try {
      final bytes = await PdfService.buildPricesPdf(
        items: _items,
        prices: _prices,
        stores: _stores,
        lastUpdated: _lastUpdated,
      );
      await Printing.sharePdf(bytes: bytes, filename: 'цены.pdf');
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Ошибка сохранения: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _savingPdf = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Цены'),
        actions: [
          if (_lastUpdated != null)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: Center(
                child: Text(
                  'обновлено ${_formatDate(_lastUpdated!)}',
                  style: const TextStyle(fontSize: 11, color: Colors.white70),
                ),
              ),
            ),
          _fetching
              ? const Padding(
                  padding: EdgeInsets.all(16),
                  child: SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(
                          strokeWidth: 2, color: Colors.white)),
                )
              : IconButton(
                  icon: const Icon(Icons.refresh),
                  tooltip: 'Обновить цены',
                  onPressed: _fetchPrices,
                ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _stores.isEmpty
              ? Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Text('Нет данных о ценах'),
                      const SizedBox(height: 16),
                      FilledButton.icon(
                        onPressed: _fetchPrices,
                        icon: const Icon(Icons.search),
                        label: const Text('Найти цены'),
                      ),
                    ],
                  ),
                )
              : Column(
                  children: [
                    Expanded(
                      child: PriceComparisonTable(
                        items: _items,
                        prices: _prices,
                        stores: _stores,
                      ),
                    ),
                    SafeArea(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: SizedBox(
                          width: double.infinity,
                          child: FilledButton.icon(
                            onPressed: _savingPdf ? null : _savePdf,
                            icon: _savingPdf
                                ? const SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: CircularProgressIndicator(
                                        strokeWidth: 2, color: Colors.white),
                                  )
                                : const Icon(Icons.picture_as_pdf),
                            label: const Text('Сохранить PDF'),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
    );
  }

  String _formatDate(DateTime dt) =>
      '${dt.day.toString().padLeft(2, '0')}.${dt.month.toString().padLeft(2, '0')} '
      '${dt.hour.toString().padLeft(2, '0')}:${dt.minute.toString().padLeft(2, '0')}';
}
