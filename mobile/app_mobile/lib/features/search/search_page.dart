import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../core/services/client_service.dart';
import '../../core/storage/recent_searches.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../shared/components/index.dart';
import 'results_page.dart';

/// Formulaire « Réserver un billet » : départ, arrivée, date.
class SearchPage extends StatefulWidget {
  final String? depart;
  final String? arrivee;

  const SearchPage({super.key, this.depart, this.arrivee});

  @override
  State<SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends State<SearchPage> {
  String? _depart;
  String? _arrivee;
  DateTime? _date;
  List<String> _villes = [];
  List<RechercheRecente> _recentes = [];

  @override
  void initState() {
    super.initState();
    _depart = widget.depart;
    _arrivee = widget.arrivee;
    _charger();
  }

  Future<void> _charger() async {
    final recentes = await RecherchesRecentes.instance.lister();
    if (mounted) setState(() => _recentes = recentes);
    try {
      final villes = await ClientService.instance.fetchVilles();
      if (mounted) setState(() => _villes = villes);
    } catch (_) {
      // Sans la liste des villes, l'utilisateur verra une liste vide
    }
  }

  Future<void> _choisirVille({required bool depart}) async {
    final ville = await showCityPickerSheet(
      context,
      cities: _villes,
      selected: (depart ? _depart : _arrivee) ?? '',
    );
    if (ville == null || !mounted) return;
    setState(() => depart ? _depart = ville : _arrivee = ville);
  }

  void _inverser() => setState(() {
        final tmp = _depart;
        _depart = _arrivee;
        _arrivee = tmp;
      });

  Future<void> _choisirDate() async {
    final date = await showCalendrierDialog(context, initiale: _date);
    if (date != null && mounted) setState(() => _date = date);
  }

  Future<void> _rechercher({String? depart, String? arrivee, DateTime? date}) async {
    final d = depart ?? _depart;
    final a = arrivee ?? _arrivee;
    if (d == null || a == null) {
      AppWarningSnackbar.show(context, message: 'Choisissez la ville de départ et la ville d\'arrivée');
      return;
    }
    if (d == a) {
      AppWarningSnackbar.show(context, message: 'Les villes de départ et d\'arrivée sont identiques');
      return;
    }
    final quand = depart != null ? date : _date;
    await RecherchesRecentes.instance.ajouter(
      RechercheRecente(depart: d, arrivee: a, date: quand, faiteLe: DateTime.now()),
    );
    if (!mounted) return;
    await Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => ResultsPage(depart: d, arrivee: a, date: quand)),
    );
    _charger();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Réserver un billet')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(AppSpacing.lg, AppSpacing.md, AppSpacing.lg, AppSpacing.xxl),
        children: [
          _CarteItineraire(
            depart: _depart,
            arrivee: _arrivee,
            onDepart: () => _choisirVille(depart: true),
            onArrivee: () => _choisirVille(depart: false),
            onInverser: _inverser,
          ),
          const SizedBox(height: AppSpacing.lg),
          const _Libelle('Date du voyage'),
          const SizedBox(height: AppSpacing.sm),
          Row(
            children: [
              Expanded(
                child: _BoutonChamp(
                  icone: Icons.calendar_today_outlined,
                  texte: _date == null
                      ? 'Toutes les dates'
                      : DateFormat('EEE d MMM', 'fr_FR').format(_date!),
                  rempli: _date != null,
                  onTap: _choisirDate,
                ),
              ),
              if (_date != null) ...[
                const SizedBox(width: AppSpacing.sm),
                IconButton(
                  tooltip: 'Toutes les dates',
                  onPressed: () => setState(() => _date = null),
                  icon: const Icon(Icons.close_rounded, color: AppColors.textGrey),
                ),
              ],
            ],
          ),
          const SizedBox(height: AppSpacing.xl),
          SizedBox(
            height: 50,
            child: FilledButton(
              onPressed: _rechercher,
              child: const Text('Rechercher des trajets'),
            ),
          ),
          if (_recentes.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.xxl),
            Row(
              children: [
                const Expanded(child: _Libelle('Dernières recherches')),
                TextButton(
                  onPressed: () async {
                    await RecherchesRecentes.instance.effacer();
                    _charger();
                  },
                  child: const Text('Effacer'),
                ),
              ],
            ),
            ..._recentes.map(
              (r) => ListeRechercheRecente(
                recherche: r,
                onTap: () => _rechercher(depart: r.depart, arrivee: r.arrivee, date: r.date),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Bloc Départ / Arrivée relié par un trait en pointillés.
class _CarteItineraire extends StatelessWidget {
  final String? depart;
  final String? arrivee;
  final VoidCallback onDepart;
  final VoidCallback onArrivee;
  final VoidCallback onInverser;

  const _CarteItineraire({
    required this.depart,
    required this.arrivee,
    required this.onDepart,
    required this.onArrivee,
    required this.onInverser,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 8, 8, 8),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        boxShadow: AppOmbres.carte,
      ),
      child: Row(
        children: [
          Column(
            children: [
              const SizedBox(height: 22),
              const Icon(Icons.my_location_rounded, size: 18, color: AppColors.primaryBlue),
              ...List.generate(
                6,
                (_) => Container(
                  width: 2,
                  height: 4,
                  margin: const EdgeInsets.symmetric(vertical: 2),
                  color: AppColors.brandLight,
                ),
              ),
              const Icon(Icons.location_on_rounded, size: 20, color: AppColors.primaryBlue),
            ],
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              children: [
                _ChampVille(libelle: 'Départ', ville: depart, onTap: onDepart),
                const Divider(height: 1),
                _ChampVille(libelle: 'Arrivée', ville: arrivee, onTap: onArrivee),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Inverser départ et arrivée',
            onPressed: onInverser,
            style: IconButton.styleFrom(
              backgroundColor: AppColors.tealSoft,
              foregroundColor: AppColors.primaryBlue,
            ),
            icon: const Icon(Icons.swap_vert_rounded),
          ),
        ],
      ),
    );
  }
}

class _ChampVille extends StatelessWidget {
  final String libelle;
  final String? ville;
  final VoidCallback onTap;

  const _ChampVille({required this.libelle, required this.ville, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: SizedBox(
          width: double.infinity,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(libelle, style: const TextStyle(fontSize: 12, color: AppColors.textGrey)),
              const SizedBox(height: 2),
              Text(
                ville ?? 'Choisir une ville',
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  color: ville == null ? AppColors.textLight : AppColors.ink,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Libelle extends StatelessWidget {
  final String texte;
  const _Libelle(this.texte);

  @override
  Widget build(BuildContext context) => Text(
        texte,
        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.ink),
      );
}

class _BoutonChamp extends StatelessWidget {
  final IconData icone;
  final String texte;
  final bool rempli;
  final VoidCallback onTap;

  const _BoutonChamp({required this.icone, required this.texte, required this.rempli, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: rempli ? AppColors.tealSoft : AppColors.surface,
      borderRadius: BorderRadius.circular(6),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(6),
        child: Container(
          height: 48,
          padding: const EdgeInsets.symmetric(horizontal: 14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(6),
            border: Border.all(color: rempli ? AppColors.brandLight : AppColors.borderGrey),
          ),
          child: Row(
            children: [
              Icon(icone, size: 18, color: AppColors.primaryBlue),
              const SizedBox(width: 10),
              Text(
                texte,
                style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.ink),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Une ligne « Ouagadougou → Bobo-Dioulasso      12 juil. »
class ListeRechercheRecente extends StatelessWidget {
  final RechercheRecente recherche;
  final VoidCallback onTap;

  const ListeRechercheRecente({super.key, required this.recherche, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final date = recherche.date;
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Row(
          children: [
            const Icon(Icons.history_rounded, size: 18, color: AppColors.textGrey),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                '${recherche.depart}  →  ${recherche.arrivee}',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 14, color: AppColors.ink),
              ),
            ),
            Text(
              date == null ? 'Toutes dates' : DateFormat('d MMM', 'fr_FR').format(date),
              style: const TextStyle(fontSize: 12, color: AppColors.textGrey),
            ),
            const Icon(Icons.chevron_right_rounded, color: AppColors.textLight),
          ],
        ),
      ),
    );
  }
}

/// Fenêtre calendrier avec un bouton « Valider », comme sur la maquette.
Future<DateTime?> showCalendrierDialog(BuildContext context, {DateTime? initiale}) {
  final aujourdhui = DateUtils.dateOnly(DateTime.now());
  var choisie = initiale ?? aujourdhui;
  if (choisie.isBefore(aujourdhui)) choisie = aujourdhui;
  return showDialog<DateTime>(
    context: context,
    builder: (ctx) => Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
      child: StatefulBuilder(
        builder: (ctx, setLocal) => Padding(
          padding: const EdgeInsets.fromLTRB(8, 8, 8, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  const SizedBox(width: 12),
                  const Expanded(
                    child: Text(
                      'Choisir la date',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.ink),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Fermer',
                    onPressed: () => Navigator.pop(ctx),
                    icon: const Icon(Icons.close_rounded),
                  ),
                ],
              ),
              CalendarDatePicker(
                initialDate: choisie,
                firstDate: aujourdhui,
                lastDate: aujourdhui.add(const Duration(days: 90)),
                onDateChanged: (d) => setLocal(() => choisie = d),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 60),
                child: SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: () => Navigator.pop(ctx, choisie),
                    child: const Text('Valider'),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
