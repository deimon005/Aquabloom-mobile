import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import TabLayout from '../../app/(tabs)/_layout';

jest.mock('expo-router', () => ({
  Tabs: Object.assign(
    jest.fn(() => null),
    { Screen: () => null },
  ),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: jest.fn(),
}));

const tabs = jest.mocked(Tabs);
const insets = jest.mocked(useSafeAreaInsets);

function setBottomInset(bottom: number) {
  insets.mockReturnValue({ top: 24, right: 6, bottom, left: 6 });
}

function currentTabBarStyle() {
  const options = tabs.mock.lastCall?.[0].screenOptions;
  if (typeof options !== 'function') {
    throw new Error('Expected tab styles from the active route');
  }
  const route = { key: 'index-qa', name: 'index' };
  const args = { route } as Parameters<typeof options>[0];
  return StyleSheet.flatten(options(args).tabBarStyle);
}

it.each([0, 24, 34, 48])('reserves a bottom inset of %i dp', async (bottom) => {
  setBottomInset(bottom);
  await render(<TabLayout />);

  expect(currentTabBarStyle()).toMatchObject({
    height: 76 + bottom,
    paddingTop: 4,
    paddingBottom: 8 + bottom,
  });
});

it('updates the safe area when system navigation changes during the same session', async () => {
  setBottomInset(24);
  const { rerender } = await render(<TabLayout />);
  const gestureStyle = currentTabBarStyle();

  setBottomInset(48);
  await rerender(<TabLayout />);
  const buttonStyle = currentTabBarStyle();

  expect(buttonStyle).toMatchObject({ height: 124, paddingBottom: 56 });
  expect(gestureStyle).toMatchObject({ height: 100, paddingBottom: 32 });
});
