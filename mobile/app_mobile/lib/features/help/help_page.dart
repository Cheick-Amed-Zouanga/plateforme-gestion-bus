import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';

class HelpPage extends StatelessWidget {
  /// Ouvre les réclamations (service client). Masqué si null.
  final VoidCallback? onContact;

  const HelpPage({super.key, this.onContact});

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        if (onContact != null) ...[
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppColors.tealSoft,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Row(
              children: [
                const Icon(Icons.support_agent_rounded, color: AppColors.primaryBlue, size: 30),
                const SizedBox(width: 12),
                const Expanded(
                  child: Text(
                    'Un problème avec un billet ? Écrivez au service client.',
                    style: TextStyle(color: AppColors.ink, fontWeight: FontWeight.w600),
                  ),
                ),
                const SizedBox(width: 8),
                FilledButton(onPressed: onContact, child: const Text('Écrire')),
              ],
            ),
          ),
          const SizedBox(height: 20),
          const Text(
            'Questions fréquentes',
            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.ink),
          ),
          const SizedBox(height: 12),
        ],
        const _HelpTile(
          title: 'Comment réserver ?',
          body:
              'Recherchez un trajet, choisissez un siège puis confirmez. Un compte est requis uniquement pour commander.',
        ),
        const _HelpTile(
          title: 'Paiement',
          body:
              'Le billet est émis avec un paiement en attente. Réglez au guichet (espèces, Orange Money ou Moov Money).',
        ),
        const _HelpTile(
          title: 'Contrôle à bord',
          body:
              'Présentez le QR code de votre billet (identifiant BF-xxxxxxxx) au contrôleur.',
        ),
        const _HelpTile(
          title: 'Visiter sans compte',
          body:
              'Vous pouvez explorer les trajets sans compte. La connexion est demandée au moment de la commande.',
        ),
      ],
    );
  }
}

class _HelpTile extends StatelessWidget {
  final String title;
  final String body;

  const _HelpTile({required this.title, required this.body});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: ExpansionTile(
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
            child: Text(body, style: const TextStyle(height: 1.4, color: AppColors.textGrey)),
          ),
        ],
      ),
    );
  }
}
