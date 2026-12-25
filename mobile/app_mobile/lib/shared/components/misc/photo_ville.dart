import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Photo d'une ville.
///
/// L'application cherche `assets/images/villes/<nom-de-la-ville>.jpg`
/// (ou .jpeg, .png, .webp), en minuscules, sans accents, espaces remplacés
/// par des tirets. Exemple : « Bobo-Dioulasso » -> bobo-dioulasso.jpg.
/// Sans photo, une des images de bus de l'application est utilisée.
class PhotoVille extends StatelessWidget {
  final String ville;
  final double? height;

  const PhotoVille({super.key, required this.ville, this.height});

  static const _remplacements = [
    'assets/images/auth_bus_landscape.png',
    'assets/images/auth_moving_horizon.png',
  ];

  static Future<Set<String>>? _assets;
  static final _cache = <String, Future<String>>{};

  static Future<Set<String>> _listerAssets() {
    return _assets ??= AssetManifest.loadFromAssetBundle(rootBundle)
        .then((m) => m.listAssets().toSet())
        .catchError((_) => <String>{});
  }

  static String nomFichier(String ville) {
    const accents = {
      'à': 'a', 'â': 'a', 'ä': 'a', 'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e',
      'î': 'i', 'ï': 'i', 'ô': 'o', 'ö': 'o', 'ù': 'u', 'û': 'u', 'ü': 'u', 'ç': 'c',
    };
    final bas = ville.trim().toLowerCase();
    final sansAccents = bas.split('').map((c) => accents[c] ?? c).join();
    return sansAccents.replaceAll(RegExp(r"[^a-z0-9]+"), '-').replaceAll(RegExp(r'^-|-$'), '');
  }

  static Future<String> chemin(String ville) async {
    final assets = await _listerAssets();
    final nom = nomFichier(ville);
    for (final ext in const ['jpg', 'jpeg', 'png', 'webp']) {
      final p = 'assets/images/villes/$nom.$ext';
      if (assets.contains(p)) return p;
    }
    final somme = nom.codeUnits.fold<int>(0, (a, b) => a + b);
    return _remplacements[somme % _remplacements.length];
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<String>(
      future: _cache.putIfAbsent(ville, () => chemin(ville)),
      builder: (_, snap) {
        final p = snap.data;
        if (p == null) {
          return Container(height: height, color: const Color(0xFFEDE6DE));
        }
        return Image.asset(
          p,
          height: height,
          width: double.infinity,
          fit: BoxFit.cover,
          errorBuilder: (_, __, ___) => Container(height: height, color: const Color(0xFFEDE6DE)),
        );
      },
    );
  }
}
