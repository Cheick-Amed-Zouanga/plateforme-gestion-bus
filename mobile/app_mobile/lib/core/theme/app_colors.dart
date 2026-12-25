import 'package:flutter/material.dart';

/// Palette de couleurs de l'application TERRASO.
/// Thème clair, accent marron : mêmes couleurs que le site web.
/// Les anciens noms (primaryBlue, teal, navy...) sont gardés pour ne pas
/// casser les écrans existants ; ils pointent vers les nouvelles couleurs.
class AppColors {
  // Marque (identique au site web)
  static const Color brandDark = Color(0xFF2B1D14);
  static const Color brandStrong = Color(0xFF6B4226);
  static const Color brand = Color(0xFF8B5A2B);
  static const Color brandLight = Color(0xFFC08A4E);
  static const Color brandCream = Color(0xFFF7F3EE);

  // Texte foncé (titres)
  static const Color ink = Color(0xFF2A211B);
  static const Color textPrimary = ink;
  static const Color navy = ink; // Alias historique des titres.

  // Accents (anciens noms)
  static const Color primaryBlue = brand; // accent principal
  static const Color teal = brandLight; // accent secondaire

  // Fonds
  static const Color background = Color(0xFFFAFAFA); // presque blanc, comme la maquette
  static const Color surface = Colors.white;
  static const Color surfaceRaised = Colors.white;
  static const Color surfaceMuted = Color(0xFFF1EBE4);
  static const Color tealSoft = Color(0xFFF3E6D8); // fond doux marron clair

  // Accents
  static const Color yellow = Color(0xFFE0A82E);
  static const Color orange = brandStrong; // dégradés, contrastes

  // Texte
  static const Color textBody = Color(0xFF5B4E44);
  static const Color textGrey = Color(0xFF7A6E65);
  static const Color textLight = Color(0xFFA0958C);
  static const Color white = Colors.white;

  // Bordures et séparateurs
  static const Color borderGrey = Color(0xFFE5DCD2);

  // Statut
  static const Color errorRed = Color(0xFFC62828);
  static const Color success = Color(0xFF1B7A4A);
  static const Color warning = Color(0xFFB7791F);
  static const Color info = Color(0xFF2563EB);

  // Aliases pour rétrocompatibilité
  static const Color headerDark = navy;
  static const Color backgroundGrey = background;
}

/// Ombres douces : donnent du relief aux cartes sans les encadrer.
class AppOmbres {
  static const List<BoxShadow> carte = [
    BoxShadow(color: Color(0x14000000), blurRadius: 14, offset: Offset(0, 4)),
  ];
  static const List<BoxShadow> legere = [
    BoxShadow(color: Color(0x0F000000), blurRadius: 8, offset: Offset(0, 2)),
  ];
}
