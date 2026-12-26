import 'package:flutter/services.dart';

const _links = MethodChannel('castros_core/links');

/// Opens a link in the app that handles it: a web page, `tel:`, `https://wa.me/`. Calls are only
/// dialled, never started. False when nothing on the phone opens it.
Future<bool> openLink(Uri link) async => await _links.invokeMethod<bool>('open', {'link': '$link'}) ?? false;
