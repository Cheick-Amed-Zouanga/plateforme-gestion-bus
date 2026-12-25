import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// Une recherche de trajet faite par l'utilisateur.
class RechercheRecente {
  final String depart;
  final String arrivee;
  final DateTime? date;
  final DateTime faiteLe;

  const RechercheRecente({
    required this.depart,
    required this.arrivee,
    this.date,
    required this.faiteLe,
  });

  Map<String, dynamic> toJson() => {
        'depart': depart,
        'arrivee': arrivee,
        'date': date?.toIso8601String(),
        'faite_le': faiteLe.toIso8601String(),
      };

  static RechercheRecente? fromJson(Map<String, dynamic> j) {
    final depart = j['depart']?.toString() ?? '';
    final arrivee = j['arrivee']?.toString() ?? '';
    if (depart.isEmpty || arrivee.isEmpty) return null;
    return RechercheRecente(
      depart: depart,
      arrivee: arrivee,
      date: DateTime.tryParse(j['date']?.toString() ?? ''),
      faiteLe: DateTime.tryParse(j['faite_le']?.toString() ?? '') ?? DateTime.now(),
    );
  }
}

/// Garde sur le téléphone les 5 dernières recherches (rien n'est envoyé au serveur).
class RecherchesRecentes {
  RecherchesRecentes._();
  static final RecherchesRecentes instance = RecherchesRecentes._();

  static const _cle = 'recherches_recentes';
  static const _max = 5;

  Future<List<RechercheRecente>> lister() async {
    final prefs = await SharedPreferences.getInstance();
    final brut = prefs.getStringList(_cle) ?? [];
    final liste = <RechercheRecente>[];
    for (final s in brut) {
      try {
        final r = RechercheRecente.fromJson(Map<String, dynamic>.from(jsonDecode(s) as Map));
        if (r != null) liste.add(r);
      } catch (_) {
        // Entrée illisible : on l'ignore
      }
    }
    return liste;
  }

  Future<void> ajouter(RechercheRecente r) async {
    final liste = await lister();
    liste.removeWhere((x) => x.depart == r.depart && x.arrivee == r.arrivee);
    liste.insert(0, r);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setStringList(
      _cle,
      liste.take(_max).map((x) => jsonEncode(x.toJson())).toList(),
    );
  }

  Future<void> effacer() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_cle);
  }
}
