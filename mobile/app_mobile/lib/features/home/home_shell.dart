import 'package:flutter/material.dart';
import '../../core/storage/session_storage.dart';
import '../../core/theme/app_theme.dart';
import '../auth/login_page.dart';
import '../help/help_page.dart';
import '../profile/profile_page.dart';
import '../sav/my_sav_tickets_page.dart';
import '../tickets/my_tickets_page.dart';
import 'home_page.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;
  bool _isGuest = true;
  String? _username;

  static const _menus = [
    (icon: Icons.home_rounded, label: 'Accueil'),
    (icon: Icons.confirmation_number_outlined, label: 'Mes billets'),
    (icon: Icons.help_outline_rounded, label: 'Aide'),
    (icon: Icons.person_outline_rounded, label: 'Profil'),
  ];

  static const _titres = ['', 'Mes billets', 'Aide', 'Mon profil'];

  @override
  void initState() {
    super.initState();
    _loadSession();
  }

  Future<void> _loadSession() async {
    final guest = await SessionStorage.instance.isGuest();
    final auth = await SessionStorage.instance.isAuthenticated();
    final username = await SessionStorage.instance.getUsername();
    if (!mounted) return;
    setState(() {
      _isGuest = guest || !auth;
      _username = username;
    });
  }

  void _select(int i) => setState(() => _index = i);

  void _ouvrirReclamations() {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (ctx) => Scaffold(
          appBar: AppBar(title: const Text('Mes réclamations')),
          body: MySavTicketsPage(
            isGuest: _isGuest,
            onNeedAuth: () {
              Navigator.pop(ctx);
              _askAuth();
            },
          ),
        ),
      ),
    );
  }

  Widget _body() {
    switch (_index) {
      case 1:
        return MyTicketsPage(isGuest: _isGuest, onNeedAuth: _askAuth);
      case 2:
        return HelpPage(onContact: _ouvrirReclamations);
      case 3:
        return ProfilePage(
          isGuest: _isGuest,
          username: _username,
          onChanged: _loadSession,
          onNeedAuth: _askAuth,
        );
      default:
        return HomePage(
          isGuest: _isGuest,
          username: _username,
          onTickets: () => _select(1),
          onHelp: () => _select(2),
          onReclamations: _ouvrirReclamations,
        );
    }
  }

  Future<void> _askAuth() async {
    await Navigator.push<bool>(
      context,
      MaterialPageRoute(builder: (_) => const LoginPage(popOnSuccess: true)),
    );
    if (!mounted) return;
    await _loadSession();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      // L'accueil a son propre en-tête ; les autres onglets ont une barre de titre.
      appBar: _index == 0
          ? null
          : AppBar(
              title: Text(_titres[_index]),
              automaticallyImplyLeading: false,
              actions: [
                if (_isGuest)
                  TextButton(
                    onPressed: () async {
                      await Navigator.pushNamed(context, '/login');
                      if (!mounted) return;
                      await _loadSession();
                    },
                    child: const Text('Connexion'),
                  ),
              ],
            ),
      body: _body(),
      bottomNavigationBar: _BottomNav(
        menus: _menus,
        selected: _index,
        onSelect: _select,
      ),
    );
  }
}

/// Barre du bas : icône et libellé, un point au-dessus de l'onglet actif.
class _BottomNav extends StatelessWidget {
  final List<({IconData icon, String label})> menus;
  final int selected;
  final ValueChanged<int> onSelect;

  const _BottomNav({
    required this.menus,
    required this.selected,
    required this.onSelect,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(top: BorderSide(color: AppColors.borderGrey)),
      ),
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: 64,
          child: Row(
            children: List.generate(menus.length, (i) {
              final m = menus[i];
              final active = selected == i;
              final color = active ? AppColors.primaryBlue : AppColors.textGrey;
              return Expanded(
                child: InkWell(
                  onTap: () => onSelect(i),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      AnimatedContainer(
                        duration: const Duration(milliseconds: 200),
                        width: 5,
                        height: 5,
                        decoration: BoxDecoration(
                          color: active ? AppColors.primaryBlue : Colors.transparent,
                          shape: BoxShape.circle,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Icon(m.icon, size: 24, color: color),
                      const SizedBox(height: 3),
                      Text(
                        m.label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                          color: color,
                        ),
                      ),
                    ],
                  ),
                ),
              );
            }),
          ),
        ),
      ),
    );
  }
}
