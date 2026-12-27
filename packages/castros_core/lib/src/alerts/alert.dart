import 'package:castros_contracts/castros_contracts.dart';

/// What a tap opens. The meaning of [id] belongs to each [kind].
typedef AlertTarget<K extends Enum> = ({K kind, String id});

/// Something to remember on [date], at 09:00 in Lisbon.
final class Alert<K extends Enum> {
  const Alert({
    required this.kind,
    required this.sourceId,
    required this.targetId,
    required this.date,
    required this.title,
    this.body,
    this.offset = 0,
  });

  /// Its name is part of [id]: one that is renamed leaves the old reminders behind.
  final K kind;
  final String sourceId;

  /// See [AlertTarget]. Without spaces.
  final String targetId;
  final LisbonDate date;
  final String title;
  final String? body;

  /// 0 for the first time, 1 for the first repetition…
  final int offset;

  /// Always the same for the same reminder.
  int get id => _idOf(offset);

  /// The time before this one. Null for the first.
  int? get previousId => offset == 0 ? null : _idOf(offset - 1);

  /// 31-bit FNV-1a of `{kind}:{sourceId}:{offset}`.
  int _idOf(int offset) {
    var hash = 0x811c9dc5;
    for (final unit in '${kind.name}:$sourceId:$offset'.codeUnits) {
      hash = ((hash ^ unit) * 0x01000193) & 0xffffffff;
    }
    return hash & 0x7fffffff;
  }
}
