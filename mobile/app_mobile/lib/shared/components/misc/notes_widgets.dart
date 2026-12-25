import 'package:flutter/material.dart';
import '../../../core/network/api_client.dart';
import '../../../core/theme/app_colors.dart';

/// Étoiles de note (lecture seule), avec la moyenne et le nombre d'avis.
class EtoilesNote extends StatelessWidget {
  final double? note;
  final int? nombre;
  final double taille;
  final bool compact;

  const EtoilesNote({super.key, required this.note, this.nombre, this.taille = 13, this.compact = false});

  @override
  Widget build(BuildContext context) {
    final n = note;
    if (n == null) {
      return Text('Pas encore noté', style: TextStyle(fontSize: taille - 2, color: AppColors.textLight));
    }
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (compact)
          Icon(Icons.star_rounded, size: taille + 2, color: const Color(0xFFF5A623))
        else
          ...List.generate(5, (i) {
            final plein = n >= i + 0.75;
            final demi = !plein && n >= i + 0.25;
            return Icon(
              plein ? Icons.star_rounded : (demi ? Icons.star_half_rounded : Icons.star_outline_rounded),
              size: taille + 2,
              color: const Color(0xFFF5A623),
            );
          }),
        const SizedBox(width: 3),
        Text(
          n.toStringAsFixed(1),
          style: TextStyle(fontSize: taille - 1, fontWeight: FontWeight.w600, color: AppColors.ink),
        ),
        if (nombre != null)
          Text(' ($nombre)', style: TextStyle(fontSize: taille - 2, color: AppColors.textGrey)),
      ],
    );
  }
}

/// Étoiles à toucher pour donner une note de 1 à 5.
class EtoilesSaisie extends StatelessWidget {
  final int valeur;
  final ValueChanged<int> onChanged;

  const EtoilesSaisie({super.key, required this.valeur, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: List.generate(5, (i) {
        final rempli = i < valeur;
        return IconButton(
          tooltip: '${i + 1} étoile${i > 0 ? 's' : ''}',
          visualDensity: VisualDensity.compact,
          onPressed: () => onChanged(i + 1),
          icon: Icon(
            rempli ? Icons.star_rounded : Icons.star_outline_rounded,
            size: 34,
            color: rempli ? const Color(0xFFF5A623) : AppColors.textLight,
          ),
        );
      }),
    );
  }
}

/// Logo d'une compagnie ; à défaut, ses initiales sur une couleur fixe.
class LogoCompagnie extends StatelessWidget {
  final String nom;
  final String? logo;
  final double taille;

  const LogoCompagnie({super.key, required this.nom, required this.logo, this.taille = 40});

  static const _couleurs = [
    Color(0xFF8B5A2B), Color(0xFF2F6B4F), Color(0xFF34558B),
    Color(0xFF8B3A3A), Color(0xFF6B4F8B), Color(0xFF7A6A2B),
  ];

  String get _initiales {
    final mots = nom.trim().split(RegExp(r'\s+')).where((m) => m.isNotEmpty).toList();
    if (mots.isEmpty) return '?';
    if (mots.length == 1) return mots.first.substring(0, mots.first.length >= 2 ? 2 : 1).toUpperCase();
    return (mots[0][0] + mots[1][0]).toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final url = resolveMediaUrl(logo);
    final couleur = _couleurs[nom.codeUnits.fold<int>(0, (a, b) => a + b) % _couleurs.length];
    final repli = Container(
      color: couleur,
      alignment: Alignment.center,
      child: Text(
        _initiales,
        style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: taille * 0.36),
      ),
    );
    return Container(
      width: taille,
      height: taille,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: AppColors.surface,
        border: Border.all(color: AppColors.borderGrey),
      ),
      clipBehavior: Clip.antiAlias,
      child: url == null
          ? repli
          : Image.network(url, fit: BoxFit.cover, errorBuilder: (_, __, ___) => repli),
    );
  }
}

/// Photo ronde du chauffeur ; à défaut, une silhouette.
class PhotoChauffeur extends StatelessWidget {
  final String? photo;
  final double taille;

  const PhotoChauffeur({super.key, required this.photo, this.taille = 34});

  @override
  Widget build(BuildContext context) {
    final url = resolveMediaUrl(photo);
    final repli = Container(
      color: AppColors.tealSoft,
      child: Icon(Icons.person_rounded, color: AppColors.primaryBlue, size: taille * 0.6),
    );
    return Container(
      width: taille,
      height: taille,
      decoration: const BoxDecoration(shape: BoxShape.circle),
      clipBehavior: Clip.antiAlias,
      child: url == null ? repli : Image.network(url, fit: BoxFit.cover, errorBuilder: (_, __, ___) => repli),
    );
  }
}
