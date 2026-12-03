import { Tabs } from 'expo-router';
import { tokens } from '../../theme/tokens';
import { BrandHeader } from '../../components/BrandHeader';
import { AppIcon, type IconName } from '../../components/AppIcon';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function TabLayout() {
  const { bottom } = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={({ route }) => ({
        header: () => <BrandHeader />,
        tabBarLabelPosition: 'below-icon',
        tabBarActiveTintColor: tokens.colors.heading,
        tabBarInactiveTintColor: tokens.colors.muted,
        tabBarActiveBackgroundColor: tokens.colors.primarySoft,
        tabBarItemStyle: {
          borderRadius: 12,
          marginHorizontal: 5,
          marginVertical: 5,
          paddingVertical: 5,
        },
        tabBarStyle: {
          backgroundColor: tokens.colors.surface,
          borderTopColor: tokens.colors.border,
          // Custom dimensions override the navigator's inset-aware defaults.
          height: 76 + bottom,
          paddingTop: 4,
          paddingBottom: 8 + bottom,
        },
        // The default icon slot renders two opacity layers that Fabric
        // reparents on focus. Keep one stable icon with the label instead.
        tabBarIcon: () => null,
        tabBarIconStyle: { display: 'none' },
        tabBarLabel: ({ color, children }) => (
          <View collapsable={false} style={{ alignItems: 'center', gap: 3 }}>
            <AppIcon
              size={20}
              color={color}
              name={
                (
                  {
                    index: 'grid',
                    catalog: 'lake',
                    map: 'map',
                    profile: 'user',
                  } as Record<string, IconName>
                )[route.name] ?? 'grid'
              }
            />
            <Text style={{ color, fontSize: 11, fontWeight: '700' }}>
              {children}
            </Text>
          </View>
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Inicio' }} />
      <Tabs.Screen name="catalog" options={{ title: 'Catálogo' }} />
      <Tabs.Screen name="map" options={{ title: 'Mapa' }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil' }} />
    </Tabs>
  );
}
