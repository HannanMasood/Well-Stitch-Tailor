import 'dart:io';
import 'dart:typed_data';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path/path.dart' as p;

import '../constants/app_constants.dart';
import '../utils/formatters.dart';

/// Provides the single FirebaseAuth instance.
final firebaseAuthProvider = Provider<FirebaseAuth>((ref) => FirebaseAuth.instance);

/// Provides the Firestore instance bound to the EXISTING named database
/// (`ai-studio-a3cb5c0b-a7e3-4d71-acc0-5fd587f40a52`).
final firestoreProvider = Provider<FirebaseFirestore>((ref) {
  return FirebaseFirestore.instanceFor(
    app: Firebase.app(),
    databaseId: AppConstants.firestoreDatabaseId,
  );
});

/// Provides the FirebaseStorage instance targeting the existing bucket.
final firebaseStorageProvider = Provider<FirebaseStorage>((ref) {
  return FirebaseStorage.instanceFor(
    app: Firebase.app(),
    bucket: 'gs://${AppConstants.storageBucket}',
  );
});

/// Compresses camera/gallery photos on-device before uploading to Firebase Storage
/// so uploads succeed reliably on slow mobile shop-floor data and stay well under
/// the 5 MB limit enforced by `storage.rules`.
class StorageUploadService {
  StorageUploadService(this._storage);

  final FirebaseStorage _storage;

  Future<String> uploadCompressedImage({
    required File file,
    required String folder,
    String? customPrefix,
  }) async {
    assert(
      const ['fabrics', 'references', 'bills'].contains(folder),
      'Invalid Storage folder: $folder',
    );

    Uint8List bytes = await file.readAsBytes();
    try {
      final compressed = await FlutterImageCompress.compressWithList(
        bytes,
        minWidth: 1400,
        minHeight: 1400,
        quality: 78,
        format: CompressFormat.jpeg,
      );
      if (compressed.isNotEmpty) {
        bytes = compressed;
      }
    } catch (_) {
      // Fallback to raw bytes if platform compressor fails on an exotic format.
    }

    if (bytes.length > AppConstants.maxImageUploadBytes) {
      final tighter = await FlutterImageCompress.compressWithList(
        bytes,
        minWidth: 1024,
        minHeight: 1024,
        quality: 58,
        format: CompressFormat.jpeg,
      );
      if (tighter.isNotEmpty) {
        bytes = tighter;
      }
    }

    if (bytes.length >= AppConstants.maxImageUploadBytes) {
      throw Exception('Image is still larger than 5 MB after compression. Choose a smaller photo.');
    }

    final prefix = sanitizeId(customPrefix ?? folder, 32);
    final rawBase = p.basenameWithoutExtension(file.path);
    final safeBase = rawBase.replaceAll(RegExp(r'[^a-zA-Z0-9_-]'), '');
    final shortBase = safeBase.length > 24 ? safeBase.substring(0, 24) : safeBase;
    final ts = DateTime.now().millisecondsSinceEpoch;
    final fileName = '${prefix}_${ts}_${shortBase.isEmpty ? 'img' : shortBase}.jpg';

    final ref = _storage.ref('${AppConstants.storageRoot}/$folder/$fileName');
    final metadata = SettableMetadata(
      contentType: 'image/jpeg',
      cacheControl: 'public, max-age=31536000',
    );
    await ref.putData(bytes, metadata);
    return ref.getDownloadURL();
  }
}

final storageUploadServiceProvider = Provider<StorageUploadService>((ref) {
  return StorageUploadService(ref.watch(firebaseStorageProvider));
});
