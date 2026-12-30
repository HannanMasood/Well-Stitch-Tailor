import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Luxury tailoring palette for Well Stitch Tailor (Material 3).
class AtelierColors {
  const AtelierColors._();

  static const Color ivory = Color(0xFFFAF8F4);
  static const Color linen = Color(0xFFF2EDE4);
  static const Color parchment = Color(0xFFE7E0D3);
  static const Color charcoal = Color(0xFF1C1B19);
  static const Color charcoalSoft = Color(0xFF2B2926);
  static const Color mutedInk = Color(0xFF6B655B);
  static const Color brass = Color(0xFF9A7B3E);
  static const Color brassDark = Color(0xFF7D622E);
  static const Color brassTint = Color(0xFFF5EFE0);
  static const Color forest = Color(0xFF2E5A44);
  static const Color forestTint = Color(0xFFE8F1EC);
  static const Color amber = Color(0xFF9E621C);
  static const Color amberTint = Color(0xFFF8EFE2);
  static const Color crimson = Color(0xFF943232);
  static const Color crimsonTint = Color(0xFFF8EAEA);
  static const Color cardSurface = Color(0xFFFFFFFF);
}

class AtelierTheme {
  const AtelierTheme._();

  static ThemeData light() {
    const colorScheme = ColorScheme(
      brightness: Brightness.light,
      primary: AtelierColors.charcoal,
      onPrimary: AtelierColors.ivory,
      primaryContainer: AtelierColors.linen,
      onPrimaryContainer: AtelierColors.charcoal,
      secondary: AtelierColors.brass,
      onSecondary: Colors.white,
      secondaryContainer: AtelierColors.brassTint,
      onSecondaryContainer: AtelierColors.charcoal,
      tertiary: AtelierColors.forest,
      onTertiary: Colors.white,
      tertiaryContainer: AtelierColors.forestTint,
      onTertiaryContainer: AtelierColors.forest,
      error: AtelierColors.crimson,
      onError: Colors.white,
      errorContainer: AtelierColors.crimsonTint,
      onErrorContainer: AtelierColors.crimson,
      surface: AtelierColors.ivory,
      onSurface: AtelierColors.charcoal,
      surfaceContainerLowest: AtelierColors.cardSurface,
      surfaceContainerLow: AtelierColors.ivory,
      surfaceContainer: AtelierColors.linen,
      surfaceContainerHigh: Color(0xFFEDE7DC),
      surfaceContainerHighest: AtelierColors.parchment,
      onSurfaceVariant: AtelierColors.mutedInk,
      outline: AtelierColors.parchment,
      outlineVariant: Color(0xFFEFEAE0),
    );

    final baseText = GoogleFonts.dmSansTextTheme();
    final textTheme = baseText.copyWith(
      displayLarge: GoogleFonts.cormorantGaramond(
        fontSize: 38,
        fontWeight: FontWeight.w600,
        color: AtelierColors.charcoal,
        letterSpacing: -0.5,
      ),
      displayMedium: GoogleFonts.cormorantGaramond(
        fontSize: 30,
        fontWeight: FontWeight.w600,
        color: AtelierColors.charcoal,
        letterSpacing: -0.3,
      ),
      headlineMedium: GoogleFonts.cormorantGaramond(
        fontSize: 26,
        fontWeight: FontWeight.w600,
        color: AtelierColors.charcoal,
      ),
      headlineSmall: GoogleFonts.cormorantGaramond(
        fontSize: 22,
        fontWeight: FontWeight.w600,
        color: AtelierColors.charcoal,
      ),
      titleLarge: GoogleFonts.dmSans(
        fontSize: 18,
        fontWeight: FontWeight.w600,
        color: AtelierColors.charcoal,
      ),
      titleMedium: GoogleFonts.dmSans(
        fontSize: 15,
        fontWeight: FontWeight.w600,
        color: AtelierColors.charcoal,
      ),
      titleSmall: GoogleFonts.dmSans(
        fontSize: 13,
        fontWeight: FontWeight.w600,
        color: AtelierColors.charcoal,
      ),
      bodyLarge: GoogleFonts.dmSans(
        fontSize: 15,
        color: AtelierColors.charcoal,
      ),
      bodyMedium: GoogleFonts.dmSans(
        fontSize: 13.5,
        color: AtelierColors.charcoal,
      ),
      bodySmall: GoogleFonts.dmSans(
        fontSize: 12,
        color: AtelierColors.mutedInk,
      ),
      labelLarge: GoogleFonts.dmSans(
        fontSize: 13,
        fontWeight: FontWeight.w600,
        letterSpacing: 0.2,
      ),
      labelSmall: GoogleFonts.dmSans(
        fontSize: 10.5,
        fontWeight: FontWeight.w600,
        letterSpacing: 0.8,
        color: AtelierColors.mutedInk,
      ),
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: AtelierColors.ivory,
      textTheme: textTheme,
      appBarTheme: AppBarTheme(
        backgroundColor: AtelierColors.ivory,
        foregroundColor: AtelierColors.charcoal,
        elevation: 0,
        scrolledUnderElevation: 0.5,
        surfaceTintColor: Colors.transparent,
        centerTitle: false,
        titleTextStyle: GoogleFonts.cormorantGaramond(
          fontSize: 24,
          fontWeight: FontWeight.w600,
          color: AtelierColors.charcoal,
        ),
        shape: const Border(
          bottom: BorderSide(color: AtelierColors.parchment, width: 1),
        ),
      ),
      cardTheme: CardThemeData(
        color: AtelierColors.cardSurface,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: AtelierColors.parchment, width: 1),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: AtelierColors.parchment,
        thickness: 1,
        space: 1,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AtelierColors.cardSurface,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: AtelierColors.parchment),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: AtelierColors.parchment),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: AtelierColors.brass, width: 1.4),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: AtelierColors.crimson),
        ),
        hintStyle: const TextStyle(color: AtelierColors.mutedInk, fontSize: 13.5),
        labelStyle: const TextStyle(color: AtelierColors.mutedInk, fontSize: 13),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: AtelierColors.charcoal,
          foregroundColor: AtelierColors.ivory,
          elevation: 0,
          minimumSize: const Size(48, 46),
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
          textStyle: GoogleFonts.dmSans(fontSize: 13.5, fontWeight: FontWeight.w600),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: AtelierColors.charcoal,
          minimumSize: const Size(44, 44),
          side: const BorderSide(color: AtelierColors.parchment),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
          textStyle: GoogleFonts.dmSans(fontSize: 13, fontWeight: FontWeight.w600),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: AtelierColors.brassDark,
          textStyle: GoogleFonts.dmSans(fontSize: 13, fontWeight: FontWeight.w600),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: AtelierColors.cardSurface,
        selectedColor: AtelierColors.charcoal,
        side: const BorderSide(color: AtelierColors.parchment),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        labelStyle: GoogleFonts.dmSans(fontSize: 12.5, fontWeight: FontWeight.w500),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: AtelierColors.ivory,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: AtelierColors.cardSurface,
        surfaceTintColor: Colors.transparent,
        indicatorColor: AtelierColors.brassTint,
        elevation: 0,
        height: 64,
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return GoogleFonts.dmSans(
            fontSize: 11,
            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
            color: selected ? AtelierColors.charcoal : AtelierColors.mutedInk,
          );
        }),
        iconTheme: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return IconThemeData(
            size: 22,
            color: selected ? AtelierColors.brassDark : AtelierColors.mutedInk,
          );
        }),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: AtelierColors.charcoal,
        contentTextStyle: GoogleFonts.dmSans(color: AtelierColors.ivory, fontSize: 13),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
    );
  }

  /// Tabular monospace style for PKR figures, slip numbers & measurements.
  static TextStyle mono({
    double fontSize = 13,
    FontWeight fontWeight = FontWeight.w600,
    Color color = AtelierColors.charcoal,
  }) {
    return GoogleFonts.ibmPlexMono(
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: color,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
  }
}
