import 'package:flutter/material.dart';
import '../../core/services/client_service.dart';
import '../../core/storage/recent_searches.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../shared/components/index.dart';
import '../search/results_page.dart';
import '../search/search_page.dart';

class HomePage extends StatefulWidget {
  final bool isGuest;
  final String? username;
  final VoidCallback onTickets;
  final VoidCallback onHelp;
  final VoidCallback onReclamations;

  const HomePage({
    super.key,
    required this.isGuest,
    required this.username,
    required this.onTickets,
    required this.onHelp,
    required this.onReclamations,
  });

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  List<String> _villes = [];
  List<RechercheRecente> _recentes = [];

  @override
  void initState() {
    super.initState();
    _charger();
  }

  Future<void> _charger() async {
    final recentes = await RecherchesRecentes.instance.lister();
    if (mounted) setState(() => _recentes = recentes);
    try {
      final villes = await ClientService.instance.fetchVilles();
      if (mounted) setState(() => _villes = villes);
    } catch (_) {
      // Pas de destinations affichées si le serveur ne répond pas
    }
  }

  Future<void> _ouvrirRecherche({String? arrivee}) async {
    await Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => SearchPage(arrivee: arrivee)),
    );
    _charger();
  }

  Future<void> _relancer(RechercheRecente r) async {
    await RecherchesRecentes.instance.ajouter(
      RechercheRecente(depart: r.depart, arrivee: r.arrivee, date: r.date, faiteLe: DateTime.now()),
    );
    if (!mounted) return;
    await Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => ResultsPage(depart: r.depart, arrivee: r.arrivee, date: r.date)),
    );
    _charger();
  }

  String get _prenom {
    final nom = widget.username?.trim();
    if (widget.isGuest || nom == null || nom.isEmpty) return '';
    return nom.split(RegExp(r'[\s._@]')).first;
  }

  String get _initiale => _prenom.isEmpty ? '' : _prenom[0].toUpperCase();

  @override
  Widget build(BuildContext context) {
    final largeurCarte = (MediaQuery.sizeOf(context).width - AppSpacing.lg * 2 - AppSpacing.md) / 2;
    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        onRefresh: _charger,
        child: ListView(
          padding: const EdgeInsets.only(bottom: AppSpacing.xxl),
          children: [
            // En-tête : salutation, recherche, avatar
            Padding(
              padding: const EdgeInsets.fromLTRB(AppSpacing.xl, AppSpacing.xl, AppSpacing.md, AppSpacing.lg),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _prenom.isEmpty ? 'Bonjour' : 'Bonjour, $_prenom',
                          style: const TextStyle(fontSize: 12, color: AppColors.textGrey),
                        ),
                        const SizedBox(height: 2),
                        const Text(
                          'Où allez-vous aujourd\'hui ?',
                          style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: AppColors.ink),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: 'Rechercher un trajet',
                    onPressed: _ouvrirRecherche,
                    icon: const Icon(Icons.search_rounded, color: AppColors.ink, size: 26),
                  ),
                  if (_initiale.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(left: 2, right: 6),
                      child: CircleAvatar(
                        radius: 16,
                        backgroundColor: AppColors.primaryBlue,
                        child: Text(
                          _initiale,
                          style: const TextStyle(color: AppColors.white, fontWeight: FontWeight.w600, fontSize: 14),
                        ),
                      ),
                    ),
                ],
              ),
            ),

            // Raccourcis carrés
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              child: Row(
                children: [
                  _Raccourci(icone: Icons.directions_bus_filled_rounded, libelle: 'Réserver', principal: true, onTap: _ouvrirRecherche),
                  _Raccourci(icone: Icons.confirmation_number_rounded, libelle: 'Billets', onTap: widget.onTickets),
                  _Raccourci(icone: Icons.support_agent_rounded, libelle: 'Réclamer', onTap: widget.onReclamations),
                  _Raccourci(icone: Icons.help_rounded, libelle: 'Aide', onTap: widget.onHelp),
                ],
              ),
            ),

            // Destinations populaires
            if (_villes.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.xxl),
              _TitreSection(titre: 'Destinations populaires', action: 'Tout voir', onAction: _ouvrirRecherche),
              const SizedBox(height: AppSpacing.sm),
              SizedBox(
                height: 186,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.fromLTRB(AppSpacing.lg, 2, AppSpacing.lg, 12),
                  itemCount: _villes.length.clamp(0, 10),
                  separatorBuilder: (_, __) => const SizedBox(width: AppSpacing.md),
                  itemBuilder: (_, i) => _CarteDestination(
                    ville: _villes[i],
                    largeur: largeurCarte,
                    onTap: () => _ouvrirRecherche(arrivee: _villes[i]),
                  ),
                ),
              ),
            ],

            // Bandeau « offre »
            const SizedBox(height: AppSpacing.lg),
            _TitreSection(titre: 'À la une'),
            const SizedBox(height: AppSpacing.sm),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
              child: _Bandeau(onTap: _ouvrirRecherche),
            ),

            // Dernières recherches
            const SizedBox(height: AppSpacing.xxl),
            _TitreSection(titre: 'Dernières recherches'),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
              child: _recentes.isEmpty
                  ? const Padding(
                      padding: EdgeInsets.symmetric(vertical: AppSpacing.md),
                      child: Text(
                        'Vos recherches de trajets apparaîtront ici.',
                        style: TextStyle(color: AppColors.textGrey, fontSize: 13),
                      ),
                    )
                  : Column(
                      children: _recentes
                          .map((r) => ListeRechercheRecente(recherche: r, onTap: () => _relancer(r)))
                          .toList(),
                    ),
            ),

            if (widget.isGuest) ...[
              const SizedBox(height: AppSpacing.lg),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
                child: CompactInfoCard(
                  message: 'Vous visitez sans compte. Connectez-vous au moment de réserver.',
                  type: InfoCardType.info,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _TitreSection extends StatelessWidget {
  final String titre;
  final String? action;
  final VoidCallback? onAction;

  const _TitreSection({required this.titre, this.action, this.onAction});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: AppSpacing.lg, right: AppSpacing.sm),
      child: SizedBox(
        height: 36,
        child: Row(
          children: [
            Expanded(
              child: Text(
                titre,
                style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.ink),
              ),
            ),
            if (action != null)
              TextButton(
                onPressed: onAction,
                child: Text(action!, style: const TextStyle(fontSize: 12)),
              ),
          ],
        ),
      ),
    );
  }
}

/// Raccourci carré : plein (marron) pour l'action principale, clair pour les autres.
class _Raccourci extends StatelessWidget {
  final IconData icone;
  final String libelle;
  final bool principal;
  final VoidCallback onTap;

  const _Raccourci({required this.icone, required this.libelle, required this.onTap, this.principal = false});

  @override
  Widget build(BuildContext context) {
    final couleur = principal ? AppColors.white : AppColors.primaryBlue;
    return Expanded(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6),
        child: AspectRatio(
          aspectRatio: 1,
          child: Material(
            color: principal ? AppColors.primaryBlue : AppColors.tealSoft,
            borderRadius: BorderRadius.circular(6),
            elevation: principal ? 3 : 0,
            shadowColor: AppColors.primaryBlue.withValues(alpha: 0.4),
            child: InkWell(
              onTap: onTap,
              borderRadius: BorderRadius.circular(6),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(icone, color: couleur, size: 26),
                  const SizedBox(height: 6),
                  Text(
                    libelle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: couleur),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Carte de destination : photo en haut, nom et sous-titre en bas.
class _CarteDestination extends StatelessWidget {
  final String ville;
  final double largeur;
  final VoidCallback onTap;

  const _CarteDestination({required this.ville, required this.largeur, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: largeur,
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(8),
        boxShadow: AppOmbres.carte,
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(8),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              PhotoVille(ville: ville, height: 108),
              Padding(
                padding: const EdgeInsets.fromLTRB(10, 9, 10, 0),
                child: Text(
                  ville,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.ink),
                ),
              ),
              const Padding(
                padding: EdgeInsets.fromLTRB(10, 1, 10, 0),
                child: Row(
                  children: [
                    Icon(Icons.place_outlined, size: 12, color: AppColors.textGrey),
                    SizedBox(width: 3),
                    Text('Burkina Faso', style: TextStyle(fontSize: 10, color: AppColors.textGrey)),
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

/// Grand bandeau photo avec un message et un appel à l'action.
class _Bandeau extends StatelessWidget {
  final VoidCallback onTap;
  const _Bandeau({required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 150,
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(8), boxShadow: AppOmbres.carte),
      child: Material(
        borderRadius: BorderRadius.circular(8),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Stack(
            fit: StackFit.expand,
            children: [
              Image.asset('assets/images/auth_bus_landscape.png', fit: BoxFit.cover),
              const DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: [Color(0xE62B1D14), Color(0x002B1D14)],
                    begin: Alignment.centerLeft,
                    end: Alignment.centerRight,
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Text(
                      'Réservez en ligne,\nvoyagez sereinement',
                      style: TextStyle(color: AppColors.white, fontSize: 16, fontWeight: FontWeight.w600, height: 1.3),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Choisissez votre siège en quelques secondes',
                      style: TextStyle(color: AppColors.white.withValues(alpha: 0.85), fontSize: 11),
                    ),
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(4)),
                      child: const Text(
                        'Réserver',
                        style: TextStyle(color: AppColors.brandStrong, fontSize: 12, fontWeight: FontWeight.w600),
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
