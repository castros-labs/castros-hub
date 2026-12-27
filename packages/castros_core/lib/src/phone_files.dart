import 'dart:io';

import 'package:flutter/services.dart';

const _files = MethodChannel('castros_core/files');

/// Writes the image of [from] in [to] as a JPEG with at most [maxSide] pixels on each side, the right
/// way up and with nothing about where or when it was taken. False when it is not an image.
Future<bool> shrinkImage(File from, File to, {required int maxSide, int quality = 80}) async =>
    await _files.invokeMethod<bool>('shrink', {
      'from': from.path,
      'to': to.path,
      'maxSide': maxSide,
      'quality': quality,
    }) ??
    false;

/// Writes the video [from] in [to] as an MP4, with the same picture and sound and nothing about where or
/// when it was made. False when it is not a video that fits in one.
Future<bool> copyVideo(File from, File to) async =>
    await _files.invokeMethod<bool>('video', {'from': from.path, 'to': to.path}) ?? false;

/// Opens [file] in an app of the phone. False when none does.
Future<bool> viewFile(File file, {required String name, required String mimeType}) =>
    _give('view', file, name, mimeType);

/// The share sheet of Android: WhatsApp, e-mail… False when it did not open.
Future<bool> shareFile(File file, {required String name, required String mimeType}) =>
    _give('share', file, name, mimeType);

Future<bool> _give(String how, File file, String name, String mimeType) async =>
    await _files.invokeMethod<bool>(how, {'path': file.path, 'name': name, 'mimeType': mimeType}) ?? false;
