import 'package:flutter/material.dart';
import '../../core/services/auth_service.dart';
import '../../core/theme/app_theme.dart';
import '../sav/my_sav_tickets_page.dart';

/// Onglet « Profil » : avatar, nom, réclamations, à propos, connexion.
class ProfilePage extends StatelessWidget {
  final bool isGuest;
  final String? username;
  final VoidCallback onChanged;
  final VoidCallback? onNeedAuth;

  const ProfilePage({
    super.key,
    required this.isGuest,
    required this.username,
    required this.onChanged,
    this.onNeedAuth,
  });

  String get _initiales {
    final nom = (username ?? '').trim();
    if (isGuest || nom.isEmpty) return '';
    final mots = nom.split(RegExp(r'[\s._@]+')).where((m) => m.isNotEmpty).toList();
    if (mots.length >= 2) return (mots[0][0] + mots[1][0]).toUpperCase();
    return nom.substring(0, nom.length >= 2 ? 2 : 1).toUpperCase();
  }

  void _ouvrirReclamations(BuildContext context) {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => Scaffold(
          appBar: AppBar(title: const Text('Mes réclamations')),
          body: MySavTicketsPage(
            isGuest: isGuest,
            onNeedAuth: () {
              Navigator.pop(context);
              (onNeedAuth ?? () {})();
            },
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 28, 20, 28),
      children: [
        Center(
          child: CircleAvatar(
            radius: 46,
            backgroundColor: AppColors.tealSoft,
            child: _initiales.isEmpty
                ? const Icon(Icons.person_outline_rounded, size: 44, color: AppColors.primaryBlue)
                : Text(
                    _initiales,
                    style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: AppColors.primaryBlue),
                  ),
          ),
        ),
        const SizedBox(height: 14),
        Text(
          isGuest ? 'Visiteur' : (username ?? 'Client'),
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: AppColors.ink),
        ),
        const SizedBox(height: 4),
        Text(
          isGuest ? 'Créez un compte pour réserver et retrouver vos billets.' : 'Compte client TERRASO',
          textAlign: TextAlign.center,
          style: const TextStyle(color: AppColors.textGrey, fontSize: 13),
        ),
        const SizedBox(height: 28),
        _Ligne(
          icone: Icons.support_agent_rounded,
          titre: 'Mes réclamations',
          sousTitre: 'Vos demandes au service client',
          onTap: () => _ouvrirReclamations(context),
        ),
        _Ligne(
          icone: Icons.info_outline_rounded,
          titre: 'À propos',
          sousTitre: 'TERRASO, application client',
          onTap: () => showAboutDialog(
            context: context,
            applicationName: 'TERRASO',
            applicationVersion: '1.0.0',
            applicationLegalese: 'Réservation de billets de bus',
          ),
        ),
        const SizedBox(height: 24),
        if (isGuest) ...[
          SizedBox(
            height: 50,
            child: FilledButton(
              onPressed: () async {
                await Navigator.pushNamed(context, '/login');
                onChanged();
              },
              child: const Text('Se connecter'),
            ),
          ),
          const SizedBox(height: 12),
          OutlinedButton(
            onPressed: () async {
              await Navigator.pushNamed(context, '/register');
              onChanged();
            },
            child: const Text('Créer un compte'),
          ),
        ] else
          OutlinedButton.icon(
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.errorRed,
              side: const BorderSide(color: AppColors.errorRed),
            ),
            onPressed: () async {
              await AuthService.instance.logout();
              if (!context.mounted) return;
              Navigator.pushNamedAndRemoveUntil(context, '/welcome', (_) => false);
            },
            icon: const Icon(Icons.logout_rounded),
            label: const Text('Se déconnecter'),
          ),
      ],
    );
  }
}

class _Ligne extends StatelessWidget {
  final IconData icone;
  final String titre;
  final String sousTitre;
  final VoidCallback onTap;

  const _Ligne({required this.icone, required this.titre, required this.sousTitre, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        leading: Icon(icone, color: AppColors.primaryBlue),
        title: Text(titre, style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink)),
        subtitle: Text(sousTitre, style: const TextStyle(fontSize: 12, color: AppColors.textGrey)),
        trailing: const Icon(Icons.chevron_right_rounded, color: AppColors.textLight),
        onTap: onTap,
      ),
    );
  }
}
