import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../models/item.dart';
import '../../services/item_service.dart';
import '../../widgets/item_row.dart';

class ItemsScreen extends StatefulWidget {
  const ItemsScreen({super.key, required this.projectId});
  final String projectId;
  @override
  State<ItemsScreen> createState() => _ItemsScreenState();
}

class _ItemsScreenState extends State<ItemsScreen> {
  Future<void> _showAddItemDialog() async {
    final nameCtrl = TextEditingController();
    final qtyCtrl = TextEditingController(text: '1');
    final unitCtrl = TextEditingController(text: 'шт');

    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Добавить позицию'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: nameCtrl,
              autofocus: true,
              decoration: const InputDecoration(
                  labelText: 'Название', border: OutlineInputBorder()),
            ),
            const SizedBox(height: 8),
            Row(children: [
              Expanded(
                child: TextField(
                  controller: qtyCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                      labelText: 'Кол-во', border: OutlineInputBorder()),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: TextField(
                  controller: unitCtrl,
                  decoration: const InputDecoration(
                      labelText: 'Ед.', border: OutlineInputBorder()),
                ),
              ),
            ]),
          ],
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Отмена')),
          FilledButton(
            onPressed: () async {
              final name = nameCtrl.text.trim();
              if (name.isEmpty) return;
              final qty = double.tryParse(qtyCtrl.text) ?? 1;
              final unit =
                  unitCtrl.text.trim().isEmpty ? 'шт' : unitCtrl.text.trim();
              Navigator.pop(ctx);
              await ItemService.addItem(
                ItemDraft(name: name, quantity: qty, unit: unit),
                widget.projectId,
              );
            },
            child: const Text('Добавить'),
          ),
        ],
      ),
    );
  }

  Future<void> _showEditDialog(Item item) async {
    final nameCtrl = TextEditingController(text: item.name);
    final qtyCtrl = TextEditingController(text: item.quantity.toString());
    final unitCtrl = TextEditingController(text: item.unit);

    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Редактировать'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: nameCtrl,
              autofocus: true,
              decoration: const InputDecoration(
                  labelText: 'Название', border: OutlineInputBorder()),
            ),
            const SizedBox(height: 8),
            Row(children: [
              Expanded(
                child: TextField(
                  controller: qtyCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                      labelText: 'Кол-во', border: OutlineInputBorder()),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: TextField(
                  controller: unitCtrl,
                  decoration: const InputDecoration(
                      labelText: 'Ед.', border: OutlineInputBorder()),
                ),
              ),
            ]),
          ],
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Отмена')),
          FilledButton(
            onPressed: () async {
              Navigator.pop(ctx);
              await ItemService.updateItem(
                item.id,
                name: nameCtrl.text.trim(),
                quantity: double.tryParse(qtyCtrl.text),
                unit: unitCtrl.text.trim(),
              );
            },
            child: const Text('Сохранить'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Список позиций'),
        leading: BackButton(onPressed: () => context.pop()),
        actions: [
          IconButton(
            icon: const Icon(Icons.search),
            tooltip: 'Найти цены',
            onPressed: () =>
                context.push('/projects/${widget.projectId}/prices'),
          ),
        ],
      ),
      body: StreamBuilder<List<Item>>(
        stream: ItemService.watchItems(widget.projectId),
        builder: (ctx, snap) {
          if (snap.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          final items = snap.data ?? [];
          if (items.isEmpty) {
            return const Center(
              child: Text(
                  'Список пуст.\nНажмите микрофон чтобы добавить позиции.',
                  textAlign: TextAlign.center),
            );
          }
          return ListView.builder(
            itemCount: items.length,
            itemBuilder: (ctx, i) => ItemRow(
              item: items[i],
              onEdit: () => _showEditDialog(items[i]),
            ),
          );
        },
      ),
      floatingActionButton: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          FloatingActionButton.small(
            heroTag: 'add',
            onPressed: _showAddItemDialog,
            child: const Icon(Icons.add),
          ),
          const SizedBox(height: 8),
          FloatingActionButton(
            heroTag: 'mic',
            onPressed: () =>
                context.push('/projects/${widget.projectId}/record'),
            child: const Icon(Icons.mic),
          ),
        ],
      ),
    );
  }
}
