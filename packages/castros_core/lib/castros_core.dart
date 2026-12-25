/// Shared Flutter code for castros-finance and castros-tech (ADR-0011).
library;

export 'src/app.dart';
export 'src/auth/owner_session.dart';
export 'src/config.dart';
export 'src/drive/drive_client.dart' show DriveClient;
export 'src/drive/drive_uploads.dart';
export 'src/drive/upload_database.dart' show Upload, UploadIssue, UploadKind, UploadState;
export 'src/drive/upload_runner.dart' show UploadTarget;
export 'src/firebase/castros_firebase.dart';
export 'src/l10n/format.dart';
export 'src/l10n/strings.dart';
export 'src/preferences.dart' show sharedPreferencesProvider;
export 'src/security/biometric_gate.dart';
export 'src/security/secure_window.dart';
export 'src/theme/castros_theme.dart';
export 'src/widgets/centered_card.dart';
export 'src/widgets/coming_soon.dart';
export 'src/widgets/core_settings.dart';
export 'src/widgets/euro_field.dart';
export 'src/widgets/owner_gate.dart';
