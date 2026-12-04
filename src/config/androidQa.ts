import Constants from 'expo-constants';
import { Platform } from 'react-native';

export const qaAndroidPackage = 'com.aquabloom.mobile.qa';

export const androidQa =
  Platform.OS === 'android' &&
  process.env.EXPO_PUBLIC_AQUABLOOM_QA === '1' &&
  Constants.expoConfig?.android?.package === qaAndroidPackage;

export const qaApiUrl = 'https://api.aquabloom.invalid';
export const qaAuthUrl = 'https://auth.aquabloom.invalid';
