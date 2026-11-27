import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Watching together became shared lists (2.4.3). Old What's New rows (2.4.0–
 * 2.4.2, `to: '/together'`), links and habits still land: on Lists, or on the
 * join box for `?join=1`.
 */
export default function TogetherRedirect() {
  const { join } = useLocalSearchParams<{ join?: string }>();
  return <Redirect href={join === '1' ? '/shared?join=1' : '/lists'} />;
}
