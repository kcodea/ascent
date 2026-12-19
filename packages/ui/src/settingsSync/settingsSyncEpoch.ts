/**
 * SETTINGS THAT FOLLOW THE ACCOUNT: a counter that goes up each time settings were taken from the account
 * (R-SETTINGS-SYNC-01). The audio levels live in plain module variables, and the Settings page copies them into its
 * sliders once when the tab opens; it keys that tab by this counter so an open page shows the values just applied.
 * Changes only when the account's settings land (sign-in, or a tab coming back), never during play.
 */
import { create } from 'zustand';

export const useSettingsSyncEpoch = create<{ epoch: number }>(() => ({ epoch: 0 }));

export function noteSettingsApplied(): void {
  useSettingsSyncEpoch.setState((s) => ({ epoch: s.epoch + 1 }));
}
