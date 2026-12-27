import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lanternnight.marley',
  appName: "Marley's Lantern Night",
  webDir: 'dist',
  backgroundColor: '#1d1410',
  // Light icons in the phone's bars, on the dark evening.
  plugins: { SystemBars: { style: 'DARK' } },
};

export default config;
