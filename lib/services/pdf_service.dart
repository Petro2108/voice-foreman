import 'dart:typed_data';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import '../models/item.dart';
import '../models/price.dart';
import '../services/price_service.dart';

class PdfService {
  static Future<Uint8List> buildPricesPdf({
    required List<Item> items,
    required List<Price> prices,
    required List<String> stores,
    DateTime? lastUpdated,
  }) async {
    final doc = pw.Document();

    // Load Noto Sans — supports Cyrillic
    final ttf = await PdfGoogleFonts.notoSansRegular();
    final ttfBold = await PdfGoogleFonts.notoSansBold();

    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4.landscape,
        margin: const pw.EdgeInsets.all(24),
        build: (ctx) => [
          // Header
          pw.Text(
            'Сравнение цен',
            style: pw.TextStyle(font: ttfBold, fontSize: 18),
          ),
          if (lastUpdated != null)
            pw.Text(
              'Обновлено: ${_fmt(lastUpdated)}',
              style: pw.TextStyle(font: ttf, fontSize: 10, color: PdfColors.grey600),
            ),
          pw.SizedBox(height: 16),
          _buildTable(items, prices, stores, ttf, ttfBold),
        ],
      ),
    );

    return doc.save();
  }

  static pw.Widget _buildTable(
    List<Item> items,
    List<Price> prices,
    List<String> stores,
    pw.Font font,
    pw.Font fontBold,
  ) {
    final headerStyle = pw.TextStyle(font: fontBold, fontSize: 9);
    final cellStyle = pw.TextStyle(font: font, fontSize: 9);
    final greyStyle = pw.TextStyle(font: font, fontSize: 8, color: PdfColors.grey600);
    final greenStyle = pw.TextStyle(font: fontBold, fontSize: 9, color: PdfColors.green800);

    final headers = ['Позиция', 'Кол-во', ...stores];

    return pw.Table(
      border: pw.TableBorder.all(color: PdfColors.grey300, width: 0.5),
      columnWidths: {
        0: const pw.FlexColumnWidth(3),
        1: const pw.FixedColumnWidth(50),
        for (var i = 0; i < stores.length; i++) i + 2: const pw.FlexColumnWidth(2),
      },
      children: [
        // Header row
        pw.TableRow(
          decoration: const pw.BoxDecoration(color: PdfColors.grey200),
          children: headers
              .map((h) => pw.Padding(
                    padding: const pw.EdgeInsets.all(6),
                    child: pw.Text(h, style: headerStyle),
                  ))
              .toList(),
        ),
        // Data rows
        ...items.map((item) {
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

          return pw.TableRow(
            children: [
              pw.Padding(
                padding: const pw.EdgeInsets.all(6),
                child: pw.Text(item.name, style: cellStyle),
              ),
              pw.Padding(
                padding: const pw.EdgeInsets.all(6),
                child: pw.Text('${_fmtQty(item.quantity)} ${item.unit}', style: cellStyle),
              ),
              ...stores.map((s) {
                final price = PriceService.findPrice(prices, item.id, s);
                if (price == null) {
                  return pw.Padding(
                    padding: const pw.EdgeInsets.all(6),
                    child: pw.Text('—', style: greyStyle),
                  );
                }
                if (!price.available || price.price == null) {
                  return pw.Padding(
                    padding: const pw.EdgeInsets.all(6),
                    child: pw.Text('нет', style: greyStyle),
                  );
                }
                final total = price.price! * item.quantity;
                final isMin = total == minTotal;
                return pw.Padding(
                  padding: const pw.EdgeInsets.all(6),
                  child: pw.Column(
                    crossAxisAlignment: pw.CrossAxisAlignment.end,
                    children: [
                      pw.Text('${_fmtNum(total)} BYN', style: isMin ? greenStyle : cellStyle),
                      pw.Text('${_fmtNum(price.price!)}/ед.', style: greyStyle),
                    ],
                  ),
                );
              }),
            ],
          );
        }),
      ],
    );
  }

  static String _fmtQty(double v) =>
      v == v.truncateToDouble() ? v.toInt().toString() : v.toString();

  static String _fmtNum(double v) =>
      v == v.truncateToDouble() ? v.toInt().toString() : v.toStringAsFixed(2);

  static String _fmt(DateTime dt) =>
      '${dt.day.toString().padLeft(2, '0')}.${dt.month.toString().padLeft(2, '0')}.${dt.year} '
      '${dt.hour.toString().padLeft(2, '0')}:${dt.minute.toString().padLeft(2, '0')}';
}
