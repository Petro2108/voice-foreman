import 'package:flutter/material.dart';
import '../models/item.dart';
import '../services/item_service.dart';

class ItemRow extends StatelessWidget {
  final Item item;
  final VoidCallback? onEdit;

  const ItemRow({super.key, required this.item, this.onEdit});

  @override
  Widget build(BuildContext context) {
    return Dismissible(
      key: Key(item.id),
      direction: DismissDirection.endToStart,
      background: Container(
        alignment: Alignment.centerRight,
        color: Colors.red,
        padding: const EdgeInsets.only(right: 16),
        child: const Icon(Icons.delete, color: Colors.white),
      ),
      confirmDismiss: (_) async {
        return await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            content: Text('Удалить "${item.name}"?'),
            actions: [
              TextButton(
                  onPressed: () => Navigator.pop(ctx, false),
                  child: const Text('Нет')),
              FilledButton(
                  onPressed: () => Navigator.pop(ctx, true),
                  child: const Text('Удалить')),
            ],
          ),
        );
      },
      onDismissed: (_) => ItemService.deleteItem(item.id),
      child: ListTile(
        leading: Checkbox(
          value: item.isBought,
          onChanged: (_) => ItemService.toggleStatus(item),
        ),
        title: Text(
          item.name,
          style: TextStyle(
            decoration: item.isBought ? TextDecoration.lineThrough : null,
            color: item.isBought ? Colors.grey : null,
          ),
        ),
        subtitle: Text('${_formatQuantity(item.quantity)} ${item.unit}'),
        trailing: IconButton(
          icon: const Icon(Icons.edit_outlined),
          onPressed: onEdit,
        ),
      ),
    );
  }

  String _formatQuantity(double q) =>
      q == q.truncateToDouble() ? q.toInt().toString() : q.toString();
}
