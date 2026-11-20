export const packageRisks = ['low', 'caution', 'high', 'critical', 'unknown'] as const
export type PackageRisk = typeof packageRisks[number]
type KnownRisk = Exclude<PackageRisk, 'unknown'>

export const packageRoles = {
  framework: { risk: 'critical', names: ['android', 'com.android.shell'] },
  systemUi: { risk: 'critical', names: ['com.android.systemui'] },
  settings: { risk: 'critical', names: ['com.android.settings', 'com.android.tv.settings', 'com.android.providers.settings'] },
  launcher: { risk: 'critical', names: ['com.google.android.tvlauncher', 'com.google.android.apps.tv.launcherx', 'com.google.android.leanbacklauncher'] },
  deviceSetup: { risk: 'critical', names: ['com.google.android.tungsten.setupwraith'] },
  network: { risk: 'critical', names: ['com.android.networkstack', 'com.android.captiveportallogin', 'com.google.android.captiveportallogin'] },
  input: { risk: 'critical', names: ['com.android.bluetooth', 'com.android.inputmethod.latin', 'com.google.android.inputmethod.latin', 'com.google.android.tv.remote.service'] },
  tvInput: { risk: 'critical', names: ['com.android.providers.tv'] },
  packageManagement: { risk: 'critical', names: ['com.android.packageinstaller', 'com.android.permissioncontroller', 'com.google.android.permissioncontroller'] },
  googleServices: { risk: 'high', names: ['com.google.android.gms'] },
  mediaStorage: { risk: 'high', names: ['com.android.providers.media', 'com.android.providers.media.module'] },
  webview: { risk: 'high', names: ['com.android.webview', 'com.google.android.webview'] },
  tvServices: { risk: 'high', names: ['com.google.android.tvrecommendations'] },
  cast: { risk: 'caution', names: ['com.google.android.apps.mediashell'] },
  voiceSearch: { risk: 'caution', names: ['com.google.android.katniss'] },
  screensaver: { risk: 'caution', names: ['com.android.dreams.basic'] },
  streaming: {
    risk: 'low',
    names: ['com.amazon.amazonvideo.livingroom', 'com.disney.disneyplus', 'com.google.android.youtube.tv', 'com.netflix.ninja', 'com.spotify.tv.android'],
  },
} as const satisfies Record<string, { risk: KnownRisk, names: readonly string[] }>

export type PackageRole = keyof typeof packageRoles

const knownPackages = new Map<string, { risk: KnownRisk, role: PackageRole }>()
for (const role of Object.keys(packageRoles) as PackageRole[]) {
  const { risk, names } = packageRoles[role]
  for (const name of names) knownPackages.set(name, { risk, role })
}

export interface ReviewedPackage {
  name: string
  risk: PackageRisk
  role?: PackageRole
}

export function classifyPackage(name: string): ReviewedPackage {
  const known = knownPackages.get(name)
  return known ? { name, ...known } : { name, risk: 'unknown' }
}
