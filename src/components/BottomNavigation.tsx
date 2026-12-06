import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter, type Href } from 'expo-router';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePreferences } from '../context/PreferencesContext';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

interface NavigationItem {
  route: Href;
  path: string;
  labelEl: string;
  labelEn: string;
  icon: IconName;
  activeIcon: IconName;
  central?: boolean;
}

const ITEMS: NavigationItem[] = [
  {
    route: '/',
    path: '/',
    labelEl: 'Αρχική',
    labelEn: 'Home',
    icon: 'home-outline',
    activeIcon: 'home'
  },
  {
    route: '/history',
    path: '/history',
    labelEl: 'Ιστορικό',
    labelEn: 'History',
    icon: 'receipt-outline',
    activeIcon: 'receipt'
  },
  {
    route: '/add-expense',
    path: '/add-expense',
    labelEl: 'Προσθήκη',
    labelEn: 'Add',
    icon: 'add',
    activeIcon: 'add',
    central: true
  },
  {
    route: '/analytics',
    path: '/analytics',
    labelEl: 'Ανάλυση',
    labelEn: 'Analytics',
    icon: 'stats-chart-outline',
    activeIcon: 'stats-chart'
  },
  {
    route: '/settings',
    path: '/settings',
    labelEl: 'Ρυθμίσεις',
    labelEn: 'Settings',
    icon: 'settings-outline',
    activeIcon: 'settings'
  }
];

const SETTINGS_ROUTES = [
  '/settings',
  '/categories',
  '/budgets',
  '/savings',
  '/recurring'
];

export default function BottomNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { colors: c, greek } = usePreferences();

  function isActive(item: NavigationItem): boolean {
    if (item.path === '/settings') {
      return SETTINGS_ROUTES.includes(pathname);
    }
    if (item.path === '/history') {
      return pathname === '/history' || pathname === '/edit-expense';
    }
    return pathname === item.path;
  }

  function navigate(item: NavigationItem) {
    if (pathname === item.path) return;
    if (item.central) {
      router.push(item.route);
    } else {
      router.navigate(item.route);
    }
  }

  if (pathname === '/login' || pathname === '/register') {
    return null;
  }

  return (
    <View style={[
      styles.container,
      {
        backgroundColor: c.navigation,
        borderTopColor: c.border,
        paddingBottom: Math.max(insets.bottom, 10)
      }
    ]}>
      <View style={styles.content}>
        {ITEMS.map(item => {
          const active = isActive(item);
          const label = greek ? item.labelEl : item.labelEn;
          const tint = active ? c.accent : c.muted;

          return (
            <Pressable
              key={item.path}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: active }}
              onPress={() => navigate(item)}
              style={({ pressed }) => [
                styles.item,
                { opacity: pressed ? 0.65 : 1 }
              ]}
            >
              {item.central ? (
                <>
                  <View style={[
                    styles.addButton,
                    {
                      backgroundColor: '#557CF5',
                      borderColor: active ? c.accent : '#557CF5'
                    }
                  ]}>
                    <Ionicons name="add" size={30} color="#FFFFFF" />
                  </View>
                  <Text style={[
                    styles.label,
                    { color: c.accent, fontWeight: '600' }
                  ]}>
                    {label}
                  </Text>
                </>
              ) : (
                <>
                  <View style={[
                    styles.iconWrapper,
                    {
                      backgroundColor: active
                        ? c.accentSoft
                        : 'transparent'
                    }
                  ]}>
                    <Ionicons
                      name={active ? item.activeIcon : item.icon}
                      size={23}
                      color={tint}
                    />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.label,
                      {
                        color: tint,
                        fontWeight: active ? '600' : '400'
                      }
                    ]}
                  >
                    {label}
                  </Text>
                </>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 9,
    paddingHorizontal: 5,
    flexShrink: 0
  },
  content: {
    width: '100%',
    maxWidth: 850,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  item: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 2
  },
  iconWrapper: {
    width: 48,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center'
  },
  addButton: {
    width: 48,
    height: 44,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#557CF5',
        shadowOpacity: 0.3,
        shadowRadius: 7,
        shadowOffset: { width: 0, height: 3 }
      },
      android: {
        elevation: 4
      },
      default: {}
    })
  },
  label: {
    fontSize: 10,
    textAlign: 'center'
  }
});