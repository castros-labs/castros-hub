import 'package:castros_contracts/castros_contracts.dart';

typedef HomeSlot<C extends Enum> = ({C card, bool visible});

/// Order of the cards that can be moved and hidden. "Atenção" is not one of them: it is always there,
/// at the top. The names of the cards are stored.
abstract final class HomeLayout {
  /// Every one of [cards] once, in the stored order. One that did not exist when it was stored goes last.
  static List<HomeSlot<C>> resolve<C extends Enum>(List<C> cards, DashboardLayout? stored) {
    final byName = cards.asNameMap();
    final order = {for (final name in stored?.order ?? const <String>[]) ?byName[name], ...cards};
    final hidden = {...?stored?.hiddenCards};
    return [for (final card in order) (card: card, visible: !hidden.contains(card.name))];
  }

  static DashboardLayout store(List<HomeSlot<Enum>> slots) => DashboardLayout(
    order: [for (final slot in slots) slot.card.name],
    hiddenCards: [
      for (final slot in slots)
        if (!slot.visible) slot.card.name,
    ],
  );
}
