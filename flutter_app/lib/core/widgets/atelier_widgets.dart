import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../constants/app_constants.dart';
import '../services/firebase_service.dart';
import '../theme/atelier_theme.dart';
import '../utils/formatters.dart';

/// Displays the official Well Stitch Tailor logo without cropping, stretching,
/// or tinting its original brass/ivory artwork.
class BrandLogo extends StatelessWidget {
  const BrandLogo({
    super.key,
    this.size = 40,
    this.showBackdrop = true,
    this.borderRadius = 10,
  });

  final double size;
  final bool showBackdrop;
  final double borderRadius;

  @override
  Widget build(BuildContext context) {
    final image = Image.asset(
      AppConstants.logoAsset,
      width: size,
      height: size,
      fit: BoxFit.contain,
      filterQuality: FilterQuality.high,
      errorBuilder: (_, __, ___) => Icon(
        Icons.content_cut_rounded,
        size: size * 0.55,
        color: AtelierColors.brass,
      ),
    );

    if (!showBackdrop) return image;

    return Container(
      width: size,
      height: size,
      padding: EdgeInsets.all(size * 0.08),
      decoration: BoxDecoration(
        color: AtelierColors.ivory,
        borderRadius: BorderRadius.circular(borderRadius),
        border: Border.all(color: AtelierColors.parchment),
      ),
      child: image,
    );
  }
}

/// Compact indicator showing offline / Firestore pending-writes sync status.
class OfflineSyncBanner extends StatelessWidget {
  const OfflineSyncBanner({
    super.key,
    required this.isOffline,
    required this.hasPendingWrites,
  });

  final bool isOffline;
  final bool hasPendingWrites;

  @override
  Widget build(BuildContext context) {
    if (!isOffline && !hasPendingWrites) return const SizedBox.shrink();

    final bg = isOffline ? AtelierColors.crimsonTint : AtelierColors.amberTint;
    final fg = isOffline ? AtelierColors.crimson : AtelierColors.amber;
    final icon = isOffline ? Icons.wifi_off_rounded : Icons.cloud_upload_outlined;
    final label = isOffline
        ? 'Offline mode · Entries saved locally and will sync automatically'
        : 'Syncing pending changes to cloud...';

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      decoration: BoxDecoration(
        color: bg,
        border: Border(bottom: BorderSide(color: fg.withValues(alpha: 0.25))),
      ),
      child: Row(
        children: [
          Icon(icon, size: 16, color: fg),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              label,
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: fg),
            ),
          ),
        ],
      ),
    );
  }
}

/// Single-frame KPI tile used on Dashboard and Ledger screens.
class KpiTile extends StatelessWidget {
  const KpiTile({
    super.key,
    required this.label,
    required this.value,
    this.subtitle,
    this.icon,
    this.accentColor = AtelierColors.brass,
    this.valueColor = AtelierColors.charcoal,
  });

  final String label;
  final String value;
  final String? subtitle;
  final IconData? icon;
  final Color accentColor;
  final Color valueColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AtelierColors.cardSurface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AtelierColors.parchment),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  label.toUpperCase(),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 10.5,
                    letterSpacing: 0.7,
                    fontWeight: FontWeight.w600,
                    color: AtelierColors.mutedInk,
                  ),
                ),
              ),
              if (icon != null) Icon(icon, size: 16, color: accentColor),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: AtelierTheme.mono(
              fontSize: 17,
              fontWeight: FontWeight.w700,
              color: valueColor,
            ),
          ),
          if (subtitle != null) ...[
            const SizedBox(height: 4),
            Text(
              subtitle!,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 11.5, color: AtelierColors.mutedInk),
            ),
          ],
        ],
      ),
    );
  }
}

/// Subtle tonal status badge without oversized pill clutter.
class StatusTag extends StatelessWidget {
  const StatusTag({
    super.key,
    required this.label,
    required this.color,
    required this.backgroundColor,
  });

  final String label;
  final Color color;
  final Color backgroundColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: color.withValues(alpha: 0.2)),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          color: color,
        ),
      ),
    );
  }
}

class EmptyStateCard extends StatelessWidget {
  const EmptyStateCard({
    super.key,
    required this.icon,
    required this.title,
    required this.message,
    this.actionLabel,
    this.onAction,
  });

  final IconData icon;
  final String title;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 52,
              height: 52,
              decoration: BoxDecoration(
                color: AtelierColors.linen,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AtelierColors.parchment),
              ),
              child: Icon(icon, color: AtelierColors.brass, size: 24),
            ),
            const SizedBox(height: 12),
            Text(title, style: Theme.of(context).textTheme.titleMedium, textAlign: TextAlign.center),
            const SizedBox(height: 4),
            Text(
              message,
              style: Theme.of(context).textTheme.bodySmall,
              textAlign: TextAlign.center,
            ),
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: 14),
              ElevatedButton(onPressed: onAction, child: Text(actionLabel!)),
            ],
          ],
        ),
      ),
    );
  }
}

/// Shows a confirmation dialog and returns true if confirmed.
Future<bool> showAtelierConfirmDialog(
  BuildContext context, {
  required String title,
  required String message,
  String confirmLabel = 'Confirm',
  bool destructive = false,
}) async {
  final result = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      backgroundColor: AtelierColors.ivory,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      title: Text(title, style: Theme.of(ctx).textTheme.headlineSmall),
      content: Text(message, style: Theme.of(ctx).textTheme.bodyMedium),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(ctx).pop(false),
          child: const Text('Cancel'),
        ),
        ElevatedButton(
          style: destructive
              ? ElevatedButton.styleFrom(
                  backgroundColor: AtelierColors.crimson,
                  foregroundColor: Colors.white,
                )
              : null,
          onPressed: () => Navigator.of(ctx).pop(true),
          child: Text(confirmLabel),
        ),
      ],
    ),
  );
  return result == true;
}

/// Specialized confirmation dialog triggered by [NegativeBalanceWarningException].
Future<bool> showNegativeBalanceDialog(
  BuildContext context, {
  required double projectedBalance,
}) {
  return showAtelierConfirmDialog(
    context,
    title: 'Purse Will Go Negative',
    message:
        'This transaction will leave the shop cash box at ${formatPKR(projectedBalance)}. '
        'Do you want to continue and record it anyway?',
    confirmLabel: 'Proceed Anyway',
    destructive: true,
  );
}

/// Camera / gallery capture field that automatically compresses images and uploads
/// to Firebase Storage (`well-stitch/{folder}/...`).
class ImageCaptureField extends ConsumerStatefulWidget {
  const ImageCaptureField({
    super.key,
    required this.label,
    required this.folder,
    required this.value,
    required this.onChanged,
  });

  final String label;
  final String folder;
  final String value;
  final ValueChanged<String> onChanged;

  @override
  ConsumerState<ImageCaptureField> createState() => _ImageCaptureFieldState();
}

class _ImageCaptureFieldState extends ConsumerState<ImageCaptureField> {
  final _picker = ImagePicker();
  bool _uploading = false;
  String? _error;

  Future<void> _pickAndUpload(ImageSource source) async {
    setState(() {
      _error = null;
    });

    try {
      final picked = await _picker.pickImage(
        source: source,
        maxWidth: 1600,
        maxHeight: 1600,
        imageQuality: 85,
      );
      if (picked == null) return;

      setState(() => _uploading = true);
      final url = await ref.read(storageUploadServiceProvider).uploadCompressedImage(
            file: File(picked.path),
            folder: widget.folder,
          );
      if (!mounted) return;
      widget.onChanged(url);
    } catch (err) {
      if (!mounted) return;
      setState(() => _error = err.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          widget.label,
          style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: AtelierColors.charcoal),
        ),
        const SizedBox(height: 6),
        Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: AtelierColors.cardSurface,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: AtelierColors.parchment),
          ),
          child: Row(
            children: [
              if (widget.value.isNotEmpty)
                ClipRRect(
                  borderRadius: BorderRadius.circular(8),
                  child: Image.network(
                    widget.value,
                    width: 56,
                    height: 56,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => Container(
                      width: 56,
                      height: 56,
                      color: AtelierColors.linen,
                      child: const Icon(Icons.broken_image_outlined, color: AtelierColors.mutedInk),
                    ),
                  ),
                )
              else
                Container(
                  width: 56,
                  height: 56,
                  decoration: BoxDecoration(
                    color: AtelierColors.linen,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: const Icon(Icons.photo_outlined, color: AtelierColors.mutedInk),
                ),
              const SizedBox(width: 12),
              Expanded(
                child: Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    OutlinedButton.icon(
                      onPressed: _uploading ? null : () => _pickAndUpload(ImageSource.camera),
                      icon: const Icon(Icons.camera_alt_outlined, size: 16),
                      label: const Text('Camera'),
                    ),
                    OutlinedButton.icon(
                      onPressed: _uploading ? null : () => _pickAndUpload(ImageSource.gallery),
                      icon: const Icon(Icons.photo_library_outlined, size: 16),
                      label: const Text('Gallery'),
                    ),
                    if (widget.value.isNotEmpty && !_uploading)
                      TextButton.icon(
                        onPressed: () => widget.onChanged(''),
                        icon: const Icon(Icons.close_rounded, size: 15, color: AtelierColors.crimson),
                        label: const Text('Remove', style: TextStyle(color: AtelierColors.crimson)),
                      ),
                  ],
                ),
              ),
              if (_uploading)
                const Padding(
                  padding: EdgeInsets.only(left: 8),
                  child: SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                ),
            ],
          ),
        ),
        if (_error != null) ...[
          const SizedBox(height: 4),
          Text(_error!, style: const TextStyle(color: AtelierColors.crimson, fontSize: 11.5)),
        ],
      ],
    );
  }
}

/// Opens a keyboard-safe, smoothly scrollable Material 3 bottom sheet that never
/// traps gestures or gets covered by the soft keyboard.
Future<T?> showAtelierSheet<T>({
  required BuildContext context,
  required String title,
  String? subtitle,
  required WidgetBuilder builder,
}) {
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: AtelierColors.ivory,
    builder: (ctx) {
      final viewInsets = MediaQuery.of(ctx).viewInsets;
      return AnimatedPadding(
        duration: const Duration(milliseconds: 180),
        curve: Curves.easeOut,
        padding: EdgeInsets.only(bottom: viewInsets.bottom),
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.of(ctx).size.height * 0.92,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const SizedBox(height: 10),
              Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: AtelierColors.parchment,
                  borderRadius: BorderRadius.circular(99),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(18, 12, 10, 10),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(title, style: Theme.of(ctx).textTheme.headlineSmall),
                          if (subtitle != null) ...[
                            const SizedBox(height: 2),
                            Text(subtitle, style: Theme.of(ctx).textTheme.bodySmall),
                          ],
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.of(ctx).pop(),
                      icon: const Icon(Icons.close_rounded),
                    ),
                  ],
                ),
              ),
              const Divider(height: 1),
              Flexible(
                child: SingleChildScrollView(
                  keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                  padding: const EdgeInsets.fromLTRB(18, 16, 18, 24),
                  child: SafeArea(top: false, child: builder(ctx)),
                ),
              ),
            ],
          ),
        ),
      );
    },
  );
}
