import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Un critère de choix d'un départ. [valeur] renvoie un nombre où « plus grand = mieux »,
/// ou null si l'information manque.
class Critere {
  final String id;
  final String libelle;
  final String explication;
  final IconData icone;
  final double? Function(Map<String, dynamic> t) valeur;

  const Critere({
    required this.id,
    required this.libelle,
    required this.explication,
    required this.icone,
    required this.valeur,
  });
}

double? _num(dynamic v) => v is num ? v.toDouble() : double.tryParse(v?.toString() ?? '');

DateTime? _date(Map<String, dynamic> t, String cle) => DateTime.tryParse(t[cle]?.toString() ?? '');

final List<Critere> tousLesCriteres = [
  Critere(
    id: 'prix',
    libelle: 'Le moins cher',
    explication: 'Prix du billet',
    icone: Icons.payments_outlined,
    valeur: (t) => _num(t['prix']) == null ? null : -_num(t['prix'])!,
  ),
  Critere(
    id: 'rapidite',
    libelle: 'Le plus rapide',
    explication: 'Durée du trajet',
    icone: Icons.speed_rounded,
    valeur: (t) => _num(t['duree_min']) == null ? null : -_num(t['duree_min'])!,
  ),
  Critere(
    id: 'arrets',
    libelle: 'Le moins d\'arrêts',
    explication: 'Arrêts entre votre départ et votre arrivée',
    icone: Icons.alt_route_rounded,
    valeur: (t) => _num(t['nb_arrets']) == null ? null : -_num(t['nb_arrets'])!,
  ),
  Critere(
    id: 'arrivee',
    libelle: 'Arrivée la plus tôt',
    explication: 'Heure d\'arrivée prévue',
    icone: Icons.flag_outlined,
    valeur: (t) {
      final a = _date(t, 'arrivee_prevue');
      return a == null ? null : -a.millisecondsSinceEpoch.toDouble();
    },
  ),
  Critere(
    id: 'confort',
    libelle: 'Le plus confortable',
    explication: 'Car VIP plutôt que standard',
    icone: Icons.airline_seat_recline_extra_rounded,
    valeur: (t) => t['type_bus'] == 'VIP' ? 1 : 0,
  ),
  Critere(
    id: 'etat',
    libelle: 'Le car en meilleur état',
    explication: 'Neuf, très bon, bon ou correct',
    icone: Icons.verified_outlined,
    valeur: (t) => _num(t['rang_etat']),
  ),
  Critere(
    id: 'equipements',
    libelle: 'Le mieux équipé',
    explication: 'Climatisation, wifi, prises, toilettes',
    icone: Icons.ac_unit_rounded,
    valeur: (t) => ((t['equipements'] as List?)?.length ?? 0).toDouble(),
  ),
  Critere(
    id: 'note_voyage',
    libelle: 'Compagnie la mieux notée',
    explication: 'Note des voyageurs sur la compagnie',
    icone: Icons.star_outline_rounded,
    valeur: (t) => _num(t['note_compagnie']),
  ),
  Critere(
    id: 'note_chauffeur',
    libelle: 'Chauffeur le mieux noté',
    explication: 'Note des voyageurs sur la conduite',
    icone: Icons.sports_motorsports_outlined,
    valeur: (t) => _num((t['chauffeur'] as Map?)?['note']),
  ),
  Critere(
    id: 'places',
    libelle: 'Le plus de places libres',
    explication: 'Pour voyager plus au large',
    icone: Icons.event_seat_outlined,
    valeur: (t) => _num(t['places_disponibles']),
  ),
];

Critere? critereParId(String id) {
  for (final c in tousLesCriteres) {
    if (c.id == id) return c;
  }
  return null;
}

/// Classe les départs selon les critères choisis, dans l'ordre d'importance.
/// Chaque critère est ramené entre 0 et 1 sur la liste affichée ; le 1er critère
/// pèse le plus. Une information manquante compte pour la moyenne (0,5).
List<Map<String, dynamic>> classer(List<Map<String, dynamic>> trajets, List<String> ids) {
  final criteres = ids.map(critereParId).whereType<Critere>().toList();
  final liste = List<Map<String, dynamic>>.from(trajets);
  int parHeure(Map<String, dynamic> a, Map<String, dynamic> b) =>
      (_date(a, 'depart_prevu') ?? DateTime(2099)).compareTo(_date(b, 'depart_prevu') ?? DateTime(2099));
  if (criteres.isEmpty || liste.length < 2) {
    liste.sort(parHeure);
    return liste;
  }

  final scores = <Map<String, dynamic>, double>{};
  for (final t in liste) {
    scores[t] = 0;
  }
  for (var i = 0; i < criteres.length; i++) {
    final c = criteres[i];
    final poids = (criteres.length - i).toDouble();
    final valeurs = liste.map(c.valeur).whereType<double>().toList();
    if (valeurs.isEmpty) continue;
    final mini = valeurs.reduce((a, b) => a < b ? a : b);
    final maxi = valeurs.reduce((a, b) => a > b ? a : b);
    for (final t in liste) {
      final v = c.valeur(t);
      final norme = v == null ? 0.5 : (maxi == mini ? 1.0 : (v - mini) / (maxi - mini));
      scores[t] = scores[t]! + poids * norme;
    }
  }
  liste.sort((a, b) {
    final d = scores[b]!.compareTo(scores[a]!);
    return d != 0 ? d : parHeure(a, b);
  });
  return liste;
}

/// Étiquettes « Le moins cher », « Le plus rapide »... pour chaque départ de la liste.
Map<String, List<String>> etiquettes(List<Map<String, dynamic>> liste) {
  final res = <String, List<String>>{};
  void ajouter(Map<String, dynamic> t, String e) => res.putIfAbsent(t['id'].toString(), () => []).add(e);
  if (liste.length >= 2) {
    void meilleur(String id, String etiquette) {
      final c = critereParId(id)!;
      final valeurs = liste.map(c.valeur).whereType<double>().toList();
      if (valeurs.length < 2) return;
      final maxi = valeurs.reduce((a, b) => a > b ? a : b);
      final mini = valeurs.reduce((a, b) => a < b ? a : b);
      if (maxi == mini) return; // tous pareils : pas d'étiquette
      for (final t in liste) {
        if (c.valeur(t) == maxi) ajouter(t, etiquette);
      }
    }

    meilleur('prix', 'Le moins cher');
    meilleur('rapidite', 'Le plus rapide');
    meilleur('note_chauffeur', 'Chauffeur le mieux noté');
  }
  for (final t in liste) {
    if (t['nb_arrets'] == 0) ajouter(t, 'Direct');
  }
  return res;
}

/// Les critères choisis restent mémorisés sur le téléphone.
class CriteresMemorises {
  static const _cle = 'criteres_choix';

  static Future<List<String>> lire() async {
    final prefs = await SharedPreferences.getInstance();
    return (prefs.getStringList(_cle) ?? []).where((id) => critereParId(id) != null).toList();
  }

  static Future<void> ecrire(List<String> ids) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setStringList(_cle, ids);
  }
}
