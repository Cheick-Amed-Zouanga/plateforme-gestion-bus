import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../core/network/api_client.dart';
import '../../core/services/client_service.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../shared/components/index.dart';
import '../../shared/components/misc/notes_widgets.dart';
import 'criteres.dart';
import 'trajet_detail_page.dart';

/// Liste des départs d'un itinéraire : dates, compagnies, critères de choix.
class ResultsPage extends StatefulWidget {
  final String depart;
  final String arrivee;
  final DateTime? date;

  const ResultsPage({super.key, required this.depart, required this.arrivee, this.date});

  @override
  State<ResultsPage> createState() => _ResultsPageState();
}

class _ResultsPageState extends State<ResultsPage> {
  DateTime? _date; // null = toutes les dates
  late List<DateTime?> _onglets;
  List<Map<String, dynamic>> _trajets = [];
  bool _loading = true;
  String? _erreur;

  String? _compagnie; // identifiant de la compagnie (texte), null = toutes
  bool _parCompagnie = false;
  List<String> _criteres = [];
  int? _prixMax;

  @override
  void initState() {
    super.initState();
    _date = widget.date == null ? null : DateUtils.dateOnly(widget.date!);
    final debut = _date ?? DateUtils.dateOnly(DateTime.now());
    _onglets = [null, ...List.generate(7, (i) => debut.add(Duration(days: i)))];
    CriteresMemorises.lire().then((c) {
      if (mounted) setState(() => _criteres = c);
    });
    _charger();
  }

  Future<void> _charger() async {
    setState(() {
      _loading = true;
      _erreur = null;
    });
    try {
      final liste = await ClientService.instance.searchTrajets(
        depart: widget.depart,
        arrivee: widget.arrivee,
        date: _date == null ? null : DateFormat('yyyy-MM-dd').format(_date!),
      );
      if (!mounted) return;
      setState(() {
        _trajets = liste;
        _prixMax = null;
        if (_compagnie != null && !liste.any((t) => _idCompagnie(t) == _compagnie)) _compagnie = null;
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _erreur = e.message);
    } catch (_) {
      if (mounted) setState(() => _erreur = 'Impossible de joindre le serveur. Vérifiez votre connexion.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  static int _prix(Map<String, dynamic> t) => (t['prix'] as num?)?.round() ?? 0;

  /// Les compagnies ont un identifiant texte (UUID) : on le compare toujours en texte.
  static String _idCompagnie(Map<String, dynamic> t) => t['compagnie_id']?.toString() ?? '';

  /// Départs après filtres (compagnie, prix), classés selon les critères.
  List<Map<String, dynamic>> get _affiches {
    var liste = _trajets.where((t) => _compagnie == null || _idCompagnie(t) == _compagnie);
    final max = _prixMax;
    if (max != null) liste = liste.where((t) => _prix(t) <= max);
    return classer(liste.toList(), _criteres);
  }

  /// Une entrée par compagnie : nom, logo, note, nombre de départs, prix le plus bas.
  List<_ResumeCompagnie> get _compagnies {
    final parId = <String, _ResumeCompagnie>{};
    for (final t in _trajets) {
      final id = _idCompagnie(t);
      final r = parId.putIfAbsent(
        id,
        () => _ResumeCompagnie(
          id: id,
          nom: (t['compagnie'] ?? 'Compagnie').toString(),
          logo: t['logo_compagnie']?.toString(),
          note: (t['note_compagnie'] as num?)?.toDouble(),
          nbAvis: (t['nb_avis_compagnie'] as num?)?.toInt() ?? 0,
        ),
      );
      r.departs++;
      final p = _prix(t);
      if (p > 0 && (r.prixMin == null || p < r.prixMin!)) r.prixMin = p;
    }
    return parId.values.toList()..sort((a, b) => a.nom.compareTo(b.nom));
  }

  void _choisirDate(DateTime? d) {
    if (d == _date) return;
    setState(() => _date = d);
    _charger();
  }

  Future<void> _ouvrirCriteres() async {
    final choix = await showModalBottomSheet<_ChoixCriteres>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _FeuilleCriteres(
        criteres: _criteres,
        prixMax: _prixMax,
        prix: _trajets.map(_prix).where((p) => p > 0).toList(),
      ),
    );
    if (choix == null || !mounted) return;
    setState(() {
      _criteres = choix.criteres;
      _prixMax = choix.prixMax;
    });
    CriteresMemorises.ecrire(choix.criteres);
  }

  void _ouvrir(Map<String, dynamic> trajet) {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => TrajetDetailPage(
          trajetSummary: trajet,
          villeDepart: widget.depart,
          villeArrivee: widget.arrivee,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final pret = !_loading && _erreur == null && _trajets.isNotEmpty;
    return Scaffold(
      appBar: AppBar(title: Text('${widget.depart} → ${widget.arrivee}', overflow: TextOverflow.ellipsis)),
      body: Column(
        children: [
          _OngletsDates(onglets: _onglets, choisi: _date, onChoisir: _choisirDate),
          if (pret) ...[
            _BandeCompagnies(
              compagnies: _compagnies,
              choisie: _compagnie,
              total: _trajets.length,
              onChoisir: (id) => setState(() => _compagnie = id),
            ),
            _barreOutils(),
          ],
          Expanded(child: _contenu()),
        ],
      ),
    );
  }

  Widget _barreOutils() {
    final nbFiltres = _criteres.length + (_prixMax != null ? 1 : 0);
    return Container(
      color: AppColors.surface,
      padding: const EdgeInsets.fromLTRB(AppSpacing.lg, 4, AppSpacing.lg, 10),
      child: Row(
        children: [
          SegmentedButton<bool>(
            showSelectedIcon: false,
            style: SegmentedButton.styleFrom(
              visualDensity: VisualDensity.compact,
              textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
              selectedBackgroundColor: AppColors.tealSoft,
              selectedForegroundColor: AppColors.brandStrong,
            ),
            segments: const [
              ButtonSegment(value: false, label: Text('Par heure')),
              ButtonSegment(value: true, label: Text('Par compagnie')),
            ],
            selected: {_parCompagnie},
            onSelectionChanged: (s) => setState(() => _parCompagnie = s.first),
          ),
          const Spacer(),
          FilledButton.icon(
            style: FilledButton.styleFrom(
              minimumSize: const Size(0, 38),
              padding: const EdgeInsets.symmetric(horizontal: 12),
              backgroundColor: nbFiltres > 0 ? AppColors.primaryBlue : AppColors.tealSoft,
              foregroundColor: nbFiltres > 0 ? AppColors.white : AppColors.brandStrong,
            ),
            onPressed: _ouvrirCriteres,
            icon: const Icon(Icons.tune_rounded, size: 18),
            label: Text(nbFiltres > 0 ? 'Mes critères ($nbFiltres)' : 'Mes critères', style: const TextStyle(fontSize: 12)),
          ),
        ],
      ),
    );
  }

  Widget _contenu() {
    if (_loading) {
      return Padding(padding: const EdgeInsets.all(AppSpacing.lg), child: TripSkeleton(count: 3));
    }
    if (_erreur != null) {
      return AppErrorWidget(message: _erreur!, title: 'Recherche impossible', onRetry: _charger);
    }
    if (_trajets.isEmpty) {
      return EmptyState(
        icon: Icons.directions_bus_outlined,
        title: 'Aucun départ',
        description: _date == null
            ? 'Aucun départ prévu sur cet itinéraire pour le moment.'
            : 'Aucun départ ce jour-là. Essayez une autre date.',
      );
    }
    final liste = _affiches;
    if (liste.isEmpty) {
      return EmptyState(
        icon: Icons.filter_alt_off_rounded,
        title: 'Aucun départ à ce prix',
        description: 'Augmentez le prix maximum pour voir plus de départs.',
        buttonLabel: 'Voir tous les prix',
        onButtonTap: () => setState(() => _prixMax = null),
      );
    }
    final badges = etiquettes(liste);
    Widget carte(Map<String, dynamic> t) => Padding(
          padding: const EdgeInsets.only(bottom: AppSpacing.md),
          child: CarteDepart(
            trajet: t,
            etiquettes: badges[t['id'].toString()] ?? const [],
            afficherDate: _date == null,
            onTap: () => _ouvrir(t),
          ),
        );

    final enfants = <Widget>[];
    if (_criteres.isNotEmpty) {
      enfants.add(_RappelCriteres(criteres: _criteres, onModifier: _ouvrirCriteres));
    }
    if (_parCompagnie) {
      final groupes = <String, List<Map<String, dynamic>>>{};
      for (final t in liste) {
        groupes.putIfAbsent(_idCompagnie(t), () => []).add(t);
      }
      final resumes = {for (final c in _compagnies) c.id: c};
      for (final entree in groupes.entries) {
        enfants.add(_EnteteCompagnie(resume: resumes[entree.key]!, departs: entree.value.length));
        enfants.addAll(entree.value.map(carte));
      }
    } else {
      enfants.addAll(liste.map(carte));
    }

    return RefreshIndicator(
      onRefresh: _charger,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(AppSpacing.lg, AppSpacing.md, AppSpacing.lg, AppSpacing.xxl),
        children: enfants,
      ),
    );
  }
}

class _ResumeCompagnie {
  final String id;
  final String nom;
  final String? logo;
  final double? note;
  final int nbAvis;
  int departs = 0;
  int? prixMin;

  _ResumeCompagnie({required this.id, required this.nom, this.logo, this.note, this.nbAvis = 0});
}

// ─── Onglets de dates ──────────────────────────────────────────────────────

class _OngletsDates extends StatelessWidget {
  final List<DateTime?> onglets;
  final DateTime? choisi;
  final ValueChanged<DateTime?> onChoisir;

  const _OngletsDates({required this.onglets, required this.choisi, required this.onChoisir});

  @override
  Widget build(BuildContext context) {
    return Container(
      color: AppColors.surface,
      height: 62,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg, vertical: 9),
        itemCount: onglets.length,
        separatorBuilder: (_, __) => const SizedBox(width: 8),
        itemBuilder: (_, i) {
          final d = onglets[i];
          final actif = d == choisi;
          return Material(
            color: actif ? AppColors.primaryBlue : AppColors.tealSoft,
            borderRadius: BorderRadius.circular(6),
            child: InkWell(
              borderRadius: BorderRadius.circular(6),
              onTap: () => onChoisir(d),
              child: Container(
                width: d == null ? 96 : 84,
                alignment: Alignment.center,
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      d == null ? 'Toutes' : DateFormat('d MMM', 'fr_FR').format(d),
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: actif ? AppColors.white : AppColors.brandStrong,
                      ),
                    ),
                    Text(
                      d == null ? 'les dates' : DateFormat('EEEE', 'fr_FR').format(d),
                      style: TextStyle(
                        fontSize: 11,
                        color: actif ? AppColors.white.withValues(alpha: 0.85) : AppColors.textGrey,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

// ─── Rangée des compagnies ─────────────────────────────────────────────────

class _BandeCompagnies extends StatelessWidget {
  final List<_ResumeCompagnie> compagnies;
  final String? choisie;
  final int total;
  final ValueChanged<String?> onChoisir;

  const _BandeCompagnies({required this.compagnies, required this.choisie, required this.total, required this.onChoisir});

  @override
  Widget build(BuildContext context) {
    return Container(
      color: AppColors.surface,
      height: 104,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(AppSpacing.lg, 4, AppSpacing.lg, 8),
        children: [
          _CaseCompagnie(
            actif: choisie == null,
            onTap: () => onChoisir(null),
            visuel: Container(
              width: 40,
              height: 40,
              decoration: const BoxDecoration(color: AppColors.tealSoft, shape: BoxShape.circle),
              child: const Icon(Icons.apps_rounded, color: AppColors.primaryBlue, size: 22),
            ),
            titre: 'Toutes',
            ligne: '$total départ${total > 1 ? 's' : ''}',
          ),
          ...compagnies.map(
            (c) => _CaseCompagnie(
              actif: choisie == c.id,
              onTap: () => onChoisir(choisie == c.id ? null : c.id),
              visuel: LogoCompagnie(nom: c.nom, logo: c.logo),
              titre: c.nom,
              ligne: c.prixMin != null ? 'dès ${c.prixMin} CFA' : '${c.departs} départ${c.departs > 1 ? 's' : ''}',
            ),
          ),
        ],
      ),
    );
  }
}

class _CaseCompagnie extends StatelessWidget {
  final bool actif;
  final VoidCallback onTap;
  final Widget visuel;
  final String titre;
  final String ligne;

  const _CaseCompagnie({
    required this.actif,
    required this.onTap,
    required this.visuel,
    required this.titre,
    required this.ligne,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(8),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          width: 104,
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6),
          decoration: BoxDecoration(
            color: actif ? AppColors.tealSoft : AppColors.surface,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: actif ? AppColors.primaryBlue : AppColors.borderGrey, width: actif ? 1.5 : 1),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              visuel,
              const SizedBox(height: 4),
              Text(
                titre,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.ink),
              ),
              Text(ligne, maxLines: 1, style: const TextStyle(fontSize: 10, color: AppColors.textGrey)),
            ],
          ),
        ),
      ),
    );
  }
}

class _EnteteCompagnie extends StatelessWidget {
  final _ResumeCompagnie resume;
  final int departs;

  const _EnteteCompagnie({required this.resume, required this.departs});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 6, bottom: 10),
      child: Row(
        children: [
          LogoCompagnie(nom: resume.nom, logo: resume.logo, taille: 34),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(resume.nom, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: AppColors.ink)),
                EtoilesNote(note: resume.note, nombre: resume.nbAvis, taille: 12),
              ],
            ),
          ),
          Text('$departs départ${departs > 1 ? 's' : ''}', style: const TextStyle(fontSize: 12, color: AppColors.textGrey)),
        ],
      ),
    );
  }
}

class _RappelCriteres extends StatelessWidget {
  final List<String> criteres;
  final VoidCallback onModifier;

  const _RappelCriteres({required this.criteres, required this.onModifier});

  @override
  Widget build(BuildContext context) {
    final libelles = criteres.map(critereParId).whereType<Critere>().map((c) => c.libelle).toList();
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: InkWell(
        onTap: onModifier,
        child: Row(
          children: [
            const Icon(Icons.sort_rounded, size: 16, color: AppColors.primaryBlue),
            const SizedBox(width: 6),
            Expanded(
              child: Text(
                'Classés par : ${libelles.join(', puis ')}',
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 12, color: AppColors.textBody),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ─── Feuille « Mes critères » ──────────────────────────────────────────────

class _ChoixCriteres {
  final List<String> criteres;
  final int? prixMax;
  const _ChoixCriteres(this.criteres, this.prixMax);
}

class _FeuilleCriteres extends StatefulWidget {
  final List<String> criteres;
  final int? prixMax;
  final List<int> prix;

  const _FeuilleCriteres({required this.criteres, required this.prixMax, required this.prix});

  @override
  State<_FeuilleCriteres> createState() => _FeuilleCriteresState();
}

class _FeuilleCriteresState extends State<_FeuilleCriteres> {
  late List<String> _choisis = List.of(widget.criteres);
  late double? _prixMax = widget.prixMax?.toDouble();

  int get _mini => widget.prix.isEmpty ? 0 : widget.prix.reduce((a, b) => a < b ? a : b);
  int get _maxi => widget.prix.isEmpty ? 0 : widget.prix.reduce((a, b) => a > b ? a : b);

  void _basculer(String id) => setState(() => _choisis.contains(id) ? _choisis.remove(id) : _choisis.add(id));

  @override
  Widget build(BuildContext context) {
    final avecPrix = _maxi > _mini;
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.85,
      maxChildSize: 0.95,
      builder: (_, controleur) => Column(
        children: [
          Expanded(
            child: ListView(
              controller: controleur,
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
              children: [
                const Text('Mes critères', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.ink)),
                const SizedBox(height: 4),
                const Text(
                  'Touchez ce qui compte pour vous, du plus important au moins important. '
                  'Les départs seront classés dans cet ordre.',
                  style: TextStyle(fontSize: 12, color: AppColors.textGrey),
                ),
                const SizedBox(height: 14),
                ...tousLesCriteres.map((c) {
                  final rang = _choisis.indexOf(c.id);
                  final actif = rang >= 0;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Material(
                      color: actif ? AppColors.tealSoft : AppColors.surface,
                      borderRadius: BorderRadius.circular(8),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(8),
                        onTap: () => _basculer(c.id),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: actif ? AppColors.primaryBlue : AppColors.borderGrey),
                          ),
                          child: Row(
                            children: [
                              Icon(c.icone, color: AppColors.primaryBlue, size: 22),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(c.libelle,
                                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.ink)),
                                    Text(c.explication, style: const TextStyle(fontSize: 11, color: AppColors.textGrey)),
                                  ],
                                ),
                              ),
                              Container(
                                width: 26,
                                height: 26,
                                alignment: Alignment.center,
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: actif ? AppColors.primaryBlue : Colors.transparent,
                                  border: Border.all(color: actif ? AppColors.primaryBlue : AppColors.borderGrey, width: 1.5),
                                ),
                                child: actif
                                    ? Text('${rang + 1}',
                                        style: const TextStyle(color: AppColors.white, fontSize: 12, fontWeight: FontWeight.w700))
                                    : null,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  );
                }),
                if (avecPrix) ...[
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      const Expanded(
                        child: Text('Prix maximum', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.ink)),
                      ),
                      Text(
                        _prixMax == null ? 'Tous les prix' : 'Jusqu\'à ${_prixMax!.round()} CFA',
                        style: const TextStyle(color: AppColors.primaryBlue, fontWeight: FontWeight.w600, fontSize: 13),
                      ),
                    ],
                  ),
                  Slider(
                    value: _prixMax ?? _maxi.toDouble(),
                    min: _mini.toDouble(),
                    max: _maxi.toDouble(),
                    divisions: ((_maxi - _mini) / 100).round().clamp(1, 50),
                    onChanged: (v) => setState(() => _prixMax = v >= _maxi ? null : v),
                  ),
                ],
              ],
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 12),
              child: Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () => setState(() {
                        _choisis = [];
                        _prixMax = null;
                      }),
                      child: const Text('Tout effacer'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FilledButton(
                      style: FilledButton.styleFrom(minimumSize: const Size(0, 52)),
                      onPressed: () => Navigator.pop(context, _ChoixCriteres(_choisis, _prixMax?.round())),
                      child: const Text('Appliquer'),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// ─── Carte d'un départ ─────────────────────────────────────────────────────

class CarteDepart extends StatelessWidget {
  final Map<String, dynamic> trajet;
  final List<String> etiquettes;
  final bool afficherDate;
  final VoidCallback onTap;

  const CarteDepart({
    super.key,
    required this.trajet,
    required this.onTap,
    this.etiquettes = const [],
    this.afficherDate = false,
  });

  static const _iconesEquipements = {
    'Climatisation': Icons.ac_unit_rounded,
    'Wifi': Icons.wifi_rounded,
    'Prises': Icons.power_outlined,
    'Toilettes': Icons.wc_rounded,
  };

  static String _duree(int? m) {
    if (m == null) return '';
    if (m < 60) return '$m min';
    return '${m ~/ 60} h ${(m % 60).toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) {
    final t = trajet;
    final depart = DateTime.tryParse(t['depart_prevu']?.toString() ?? '')?.toLocal();
    final arrivee = DateTime.tryParse(t['arrivee_prevue']?.toString() ?? '')?.toLocal();
    final heure = DateFormat('HH:mm');
    final places = (t['places_disponibles'] as num?)?.toInt() ?? 0;
    final arrets = (t['nb_arrets'] as num?)?.toInt();
    final vip = t['type_bus'] == 'VIP';
    final equipements = ((t['equipements'] as List?) ?? []).map((e) => e.toString()).toList();
    final chauffeur = t['chauffeur'] is Map ? Map<String, dynamic>.from(t['chauffeur'] as Map) : null;
    final experience = (chauffeur?['annees_experience'] as num?)?.toInt() ?? 0;

    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        boxShadow: AppOmbres.carte,
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(10),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Compagnie + prix
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 12, 0, 0),
                child: Row(
                  children: [
                    LogoCompagnie(nom: (t['compagnie'] ?? '').toString(), logo: t['logo_compagnie']?.toString(), taille: 38),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            (t['compagnie'] ?? 'Compagnie').toString(),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.ink),
                          ),
                          EtoilesNote(
                            note: (t['note_compagnie'] as num?)?.toDouble(),
                            nombre: (t['nb_avis_compagnie'] as num?)?.toInt(),
                            taille: 11,
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                      decoration: const BoxDecoration(
                        color: AppColors.primaryBlue,
                        borderRadius: BorderRadius.only(topLeft: Radius.circular(6), bottomLeft: Radius.circular(6)),
                      ),
                      child: Text(
                        '${t['prix'] ?? 0} CFA',
                        style: const TextStyle(color: AppColors.white, fontSize: 13, fontWeight: FontWeight.w700),
                      ),
                    ),
                  ],
                ),
              ),

              // Horaires
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 12, 12, 0),
                child: Row(
                  children: [
                    _Heure(heure: depart == null ? '--:--' : heure.format(depart), ville: (t['ville_depart'] ?? '').toString()),
                    Expanded(
                      child: Column(
                        children: [
                          Text(_duree((t['duree_min'] as num?)?.toInt()), style: const TextStyle(fontSize: 11, color: AppColors.textGrey)),
                          Row(
                            children: [
                              const Icon(Icons.circle, size: 6, color: AppColors.brandLight),
                              Expanded(child: Container(height: 1.5, color: AppColors.brandLight)),
                              const Icon(Icons.directions_bus_rounded, size: 16, color: AppColors.primaryBlue),
                              Expanded(child: Container(height: 1.5, color: AppColors.brandLight)),
                              const Icon(Icons.circle, size: 6, color: AppColors.brandLight),
                            ],
                          ),
                          Text(
                            arrets == null ? '' : (arrets == 0 ? 'Direct' : '$arrets arrêt${arrets > 1 ? 's' : ''}'),
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: arrets == 0 ? FontWeight.w600 : FontWeight.w400,
                              color: arrets == 0 ? AppColors.success : AppColors.textGrey,
                            ),
                          ),
                        ],
                      ),
                    ),
                    _Heure(
                      heure: arrivee == null ? '--:--' : heure.format(arrivee),
                      ville: (t['ville_arrivee'] ?? '').toString(),
                      alignDroite: true,
                    ),
                  ],
                ),
              ),
              if (afficherDate && depart != null)
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 4, 12, 0),
                  child: Text(DateFormat('EEEE d MMMM', 'fr_FR').format(depart),
                      style: const TextStyle(fontSize: 11, color: AppColors.textGrey)),
                ),

              // Car : confort, état, équipements, étiquettes
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 0),
                child: Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    _Pastille(texte: vip ? 'VIP' : 'Standard', fort: vip),
                    if (t['etat_bus_libelle'] != null) _Pastille(texte: t['etat_bus_libelle'].toString()),
                    ...equipements.map((e) => Tooltip(
                          message: e,
                          child: Icon(_iconesEquipements[e] ?? Icons.check_rounded, size: 16, color: AppColors.textBody),
                        )),
                    ...etiquettes.map((e) => _Pastille(texte: e, accent: true)),
                  ],
                ),
              ),

              // Chauffeur + places
              Container(
                margin: const EdgeInsets.only(top: 12),
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
                color: AppColors.brandCream,
                child: Row(
                  children: [
                    if (chauffeur != null) ...[
                      PhotoChauffeur(photo: chauffeur['photo']?.toString()),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Chauffeur : ${chauffeur['nom']}${experience > 0 ? ' · $experience ans d\'expérience' : ''}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 11, color: AppColors.ink),
                            ),
                            EtoilesNote(
                              note: (chauffeur['note'] as num?)?.toDouble(),
                              nombre: (chauffeur['nb_avis'] as num?)?.toInt(),
                              taille: 11,
                            ),
                          ],
                        ),
                      ),
                    ] else
                      const Expanded(
                        child: Text('Chauffeur pas encore indiqué', style: TextStyle(fontSize: 11, color: AppColors.textGrey)),
                      ),
                    const SizedBox(width: 8),
                    Text(
                      places > 0 ? '$places place${places > 1 ? 's' : ''}' : 'Complet',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: places > 0 ? AppColors.success : AppColors.errorRed,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Heure extends StatelessWidget {
  final String heure;
  final String ville;
  final bool alignDroite;

  const _Heure({required this.heure, required this.ville, this.alignDroite = false});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 92,
      child: Column(
        crossAxisAlignment: alignDroite ? CrossAxisAlignment.end : CrossAxisAlignment.start,
        children: [
          Text(heure, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.ink)),
          Text(ville, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, color: AppColors.textGrey)),
        ],
      ),
    );
  }
}

class _Pastille extends StatelessWidget {
  final String texte;
  final bool fort;
  final bool accent;

  const _Pastille({required this.texte, this.fort = false, this.accent = false});

  @override
  Widget build(BuildContext context) {
    final fond = accent ? const Color(0xFFE7F3EC) : (fort ? AppColors.brandDark : AppColors.surfaceMuted);
    final couleur = accent ? AppColors.success : (fort ? const Color(0xFFF5C76B) : AppColors.textBody);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: fond, borderRadius: BorderRadius.circular(4)),
      child: Text(texte, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: couleur)),
    );
  }
}
