import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';

import { useReminderNotifications } from '@/features/reminders/useReminderNotifications';
import { colors } from '@/theme';

const TAB_ICON_SIZE = 22;

export default function TabsLayout() {
  // Mantém os avisos locais em dia enquanto o usuário está na área logada.
  useReminderNotifications();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        headerStyle: { backgroundColor: colors.brandBackground },
        headerTintColor: colors.textOnBrand,
        // A barra padrão tem 48 px (+ área segura), 5 px de respiro em cima e embaixo
        // e reserva 28 px ao ícone: sobravam 10 px e o rótulo (fonte 13) saía
        // cortado. Ícone em 22 px + rótulo 12/14 px cabem inteiros.
        tabBarIconStyle: { height: TAB_ICON_SIZE },
        tabBarLabelStyle: { fontSize: 12, lineHeight: 14 },
      }}
    >
      <Tabs.Screen
        name="garage"
        options={{
          title: 'Garagem',
          headerTitle: 'Minha Garagem',
          tabBarIcon: ({ color }) => <Ionicons name="home-outline" color={String(color)} size={TAB_ICON_SIZE} />,
        }}
      />
      <Tabs.Screen
        name="reminders"
        options={{
          title: 'Lembretes',
          tabBarIcon: ({ color }) => <Ionicons name="alarm-outline" color={String(color)} size={TAB_ICON_SIZE} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Perfil',
          tabBarIcon: ({ color }) => <Ionicons name="person-outline" color={String(color)} size={TAB_ICON_SIZE} />,
        }}
      />
    </Tabs>
  );
}
