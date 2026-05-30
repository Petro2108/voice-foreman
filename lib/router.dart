import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'screens/auth/login_screen.dart';
import 'screens/onboarding/onboarding_screen.dart';
import 'screens/projects/projects_screen.dart';
import 'screens/items/items_screen.dart';
import 'screens/recording/recording_screen.dart';
import 'screens/prices/prices_screen.dart';

GoRouter buildRouter() {
  return GoRouter(
    initialLocation: '/login',
    redirect: (context, state) {
      final session = Supabase.instance.client.auth.currentSession;
      final isLoginPage = state.matchedLocation == '/login';
      if (session == null && !isLoginPage) return '/login';
      if (session != null && isLoginPage) return '/projects';
      return null;
    },
    routes: [
      GoRoute(
        path: '/login',
        builder: (context, state) => const LoginScreen(),
      ),
      GoRoute(
        path: '/onboarding',
        builder: (context, state) => const OnboardingScreen(),
      ),
      GoRoute(
        path: '/projects',
        builder: (context, state) => const ProjectsScreen(),
      ),
      GoRoute(
        path: '/projects/:id/items',
        builder: (context, state) => ItemsScreen(
          projectId: state.pathParameters['id']!,
        ),
      ),
      GoRoute(
        path: '/projects/:id/record',
        builder: (context, state) => RecordingScreen(
          projectId: state.pathParameters['id']!,
        ),
      ),
      GoRoute(
        path: '/projects/:id/prices',
        builder: (context, state) => PricesScreen(
          projectId: state.pathParameters['id']!,
        ),
      ),
    ],
  );
}
