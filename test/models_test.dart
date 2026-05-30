import 'package:flutter_test/flutter_test.dart';
import 'package:zakaz_app/models/item.dart';
import 'package:zakaz_app/models/project.dart';

void main() {
  group('ItemDraft.fromJson', () {
    test('parses name, quantity, unit', () {
      final draft = ItemDraft.fromJson({'name': 'Цемент М400', 'quantity': 10, 'unit': 'мешок'});
      expect(draft.name, 'Цемент М400');
      expect(draft.quantity, 10.0);
      expect(draft.unit, 'мешок');
    });

    test('defaults unit to шт when missing', () {
      final draft = ItemDraft.fromJson({'name': 'Кирпич', 'quantity': 200});
      expect(draft.unit, 'шт');
    });
  });

  group('Item.fromJson', () {
    test('parses full item from DB row', () {
      final item = Item.fromJson({
        'id': 'abc',
        'project_id': 'proj',
        'name': 'Арматура 12мм',
        'quantity': 50,
        'unit': 'м',
        'status': 'нужно купить',
        'added_by': 'user1',
        'added_at': '2026-05-22T10:00:00Z',
      });
      expect(item.isBought, false);
      expect(item.quantity, 50.0);
    });
  });

  group('Project.fromJson', () {
    test('parses project correctly', () {
      final proj = Project.fromJson({
        'id': 'p1',
        'team_id': 't1',
        'name': 'Гараж',
        'created_by': 'u1',
        'created_at': '2026-05-22T08:00:00Z',
        'archived': false,
      });
      expect(proj.name, 'Гараж');
      expect(proj.archived, false);
    });
  });
}
