import React, { useEffect } from 'react';
import { useRouter } from 'expo-router';
import AccountSettingsScreen from './account-settings';

/**
 * Legacy /privacy route now renders the unified Account & Privacy Settings screen.
 */
export default function PrivacyCenterRedirectScreen() {
  const router = useRouter();
  useEffect(() => {
    router.setParams?.({});
  }, [router]);
  return <AccountSettingsScreen />;
}
