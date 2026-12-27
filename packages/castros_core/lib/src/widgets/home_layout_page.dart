import 'package:castros_contracts/castros_contracts.dart';
import 'package:material_ui/material_ui.dart';

import '../home/home_layout.dart';

/// Order and visibility of the cards of a "Hoje" screen. Every change is saved at once (RF-HUB-43).
class HomeLayoutPage<C extends Enum> extends StatelessWidget {
  const HomeLayoutPage({
    super.key,
    required this.title,
    required this.slots,
    required this.nameOf,
    required this.onChanged,
    this.hint = '',
  });

  final String title;
  final List<HomeSlot<C>> slots;
  final String Function(C card) nameOf;
  final ValueChanged<DashboardLayout> onChanged;

  /// After "Arraste para mudar a ordem."
  final String hint;

  void _save(List<HomeSlot<C>> slots) => onChanged(HomeLayout.store(slots));

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(title)),
    body: ReorderableListView(
      header: const ListTile(
        leading: Icon(Icons.notifications_active_outlined),
        title: Text('Atenção'),
        subtitle: Text('Sempre visível, no topo'),
      ),
      footer: Padding(padding: const EdgeInsets.all(16), child: Text('Arraste para mudar a ordem. $hint'.trim())),
      buildDefaultDragHandles: false,
      onReorderItem: (from, to) {
        final moved = [...slots];
        moved.insert(to, moved.removeAt(from));
        _save(moved);
      },
      children: [
        for (final (index, slot) in slots.indexed)
          SwitchListTile(
            key: ValueKey(slot.card),
            secondary: ReorderableDragStartListener(
              index: index,
              child: const Padding(
                padding: EdgeInsets.all(12),
                child: Icon(Icons.drag_handle, semanticLabel: 'Arrastar'),
              ),
            ),
            title: Text(nameOf(slot.card)),
            value: slot.visible,
            onChanged: (visible) => _save([
              for (final other in slots) other.card == slot.card ? (card: slot.card, visible: visible) : other,
            ]),
          ),
      ],
    ),
  );
}
