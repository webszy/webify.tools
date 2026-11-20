# Android TV Debloat v0.1 package catalog

Webify uses a small, independently authored catalog of exact package IDs. It
assigns risk based on each package's documented role and the potential impact
of disabling it. The 35 entries cover common TV apps and shared Android
components. The tool has no model detection or dependency information from the
TV. Differences in firmware, package IDs, and dependencies are expected.

| Risk | Classification basis |
| --- | --- |
| Critical / Protected | Known framework, setup, home screen, settings, SystemUI, connectivity, input, installation and permission components. Selection and script export are blocked. |
| High Risk | A documented shared service with potential impact on multiple apps or TV features. Exporting the disable script requires explicit confirmation. |
| Caution | An identified feature such as voice search, casting, or the default screensaver may stop working. |
| Low Risk | An identified stand-alone streaming or media app. Disabling it removes access to that app, and model-specific integrations can vary. |
| Unknown | Exact ID absent from the catalog. Verify the package on the specific model and firmware before confirming disable export. |

## Source review

- Clean Your TV supplies device-specific plaintext `debloat.txt` lists. The
  example includes model, Android version and firmware, package lines, comments
  about dependencies and concrete device quirks. Its project license is MIT.
  Its bundled Outfit font is under SIL OFL 1.1. No code, package lists or assets
  from the project are bundled by Webify.
  [License](https://github.com/Gathin23/cleanyourtv/blob/main/LICENSE)
  [Device-specific example](https://github.com/Gathin23/cleanyourtv/blob/main/examples/xiaomi-mi-tv-4a/debloat.txt)
- Universal Android Debloater Next Generation uses a package-ID keyed JSON
  catalog with `list`, `description`, `dependencies`, `neededBy`, `labels` and
  `removal` fields. The removal field uses Recommended, Advanced, Expert and
  Unsafe. Its code also represents Unlisted. The repository is GPL-3.0. Webify
  does not import or translate its lists, descriptions, dependency graph or
  removal ratings.
  [License](https://github.com/Universal-Debloater-Alliance/universal-android-debloater-next-generation/blob/main/LICENSE)
  [Catalog](https://github.com/Universal-Debloater-Alliance/universal-android-debloater-next-generation/blob/main/resources/assets/uad_lists.json)
  [Data types](https://github.com/Universal-Debloater-Alliance/universal-android-debloater-next-generation/blob/main/crates/uad-core/src/uad_lists.rs)

## Evidence by package role

| Role in the catalog | Published package identity |
| --- | --- |
| Android framework, shell and SystemUI | AOSP [framework manifest](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/core/res/AndroidManifest.xml), [Shell manifest](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/packages/Shell/AndroidManifest.xml) and [SystemUI manifest](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/packages/SystemUI/AndroidManifest.xml) |
| Settings and its storage | AOSP [Settings](https://android.googlesource.com/platform/packages/apps/Settings/+/refs/heads/main/AndroidManifest.xml), [TV Settings](https://android.googlesource.com/platform/packages/apps/TvSettings/+/refs/heads/main/Settings/AndroidManifest.xml) and [SettingsProvider](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/packages/SettingsProvider/AndroidManifest.xml) manifests |
| Device setup and home screen | Publisher listings for [TV Setup](https://play.google.com/store/apps/details?id=com.google.android.tungsten.setupwraith), [Android TV Home](https://play.google.com/store/apps/details?id=com.google.android.tvlauncher), [Google TV Home](https://play.google.com/store/apps/details?id=com.google.android.apps.tv.launcherx) and [Android TV Launcher](https://play.google.com/store/apps/details?id=com.google.android.leanbacklauncher) |
| Networking | AOSP [Network Stack](https://android.googlesource.com/platform/packages/modules/NetworkStack/+/refs/heads/main/AndroidManifest.xml) and [CaptivePortalLogin](https://android.googlesource.com/platform/packages/modules/CaptivePortalLogin/+/refs/heads/main/AndroidManifest.xml) manifests and [Network Stack module documentation](https://source.android.com/docs/core/ota/modular-system/networking) |
| Bluetooth, keyboard and remote | AOSP [Bluetooth](https://android.googlesource.com/platform/packages/modules/Bluetooth/+/refs/heads/main/android/app/AndroidManifest.xml) and [LatinIME](https://android.googlesource.com/platform/packages/inputmethods/LatinIME/+/refs/heads/main/java/AndroidManifest.xml) manifests and publisher listings for [Gboard](https://play.google.com/store/apps/details?id=com.google.android.inputmethod.latin) and [Android TV Remote Service](https://play.google.com/store/apps/details?id=com.google.android.tv.remote.service) |
| TV channel and input storage | AOSP [TvProvider manifest](https://android.googlesource.com/platform/packages/providers/TvProvider/+/refs/heads/main/AndroidManifest.xml) |
| Installation and permissions | AOSP [PackageInstaller](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/packages/PackageInstaller/AndroidManifest.xml) and [PermissionController](https://android.googlesource.com/platform/packages/modules/Permission/+/refs/heads/main/PermissionController/AndroidManifest.xml) manifests and [PermissionController module documentation](https://source.android.com/docs/core/ota/modular-system/permissioncontroller) |
| Google and Android TV services | Publisher listings for [Google Play services](https://play.google.com/store/apps/details?id=com.google.android.gms) and [Android TV Core Services](https://play.google.com/store/apps/details?id=com.google.android.tvrecommendations) |
| Media indexing and WebView | AOSP [MediaProvider manifest](https://android.googlesource.com/platform/packages/providers/MediaProvider/+/refs/heads/main/AndroidManifest.xml), [Android 10 MediaProvider manifest](https://android.googlesource.com/platform/packages/providers/MediaProvider/+/refs/heads/android10-release/AndroidManifest.xml), [WebView package config](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/core/res/res/xml/config_webview_packages.xml) and publisher listing for [Android System WebView](https://play.google.com/store/apps/details?id=com.google.android.webview) |
| Cast, voice and screensaver | Publisher listings for [Google Cast](https://play.google.com/store/apps/details?id=com.google.android.apps.mediashell) and [Google app for Android TV](https://play.google.com/store/apps/details?id=com.google.android.katniss), and the AOSP [Basic screen saver manifest](https://android.googlesource.com/platform/packages/screensavers/Basic/+/refs/heads/main/AndroidManifest.xml) |
| Streaming apps | Publisher listings for [Prime Video](https://play.google.com/store/apps/details?id=com.amazon.amazonvideo.livingroom), [Disney+](https://play.google.com/store/apps/details?id=com.disney.disneyplus), [YouTube for Android TV](https://play.google.com/store/apps/details?id=com.google.android.youtube.tv), [Netflix](https://play.google.com/store/apps/details?id=com.netflix.ninja) and [Spotify](https://play.google.com/store/apps/details?id=com.spotify.tv.android) |

## Runtime and safety boundaries

The browser validates literal IPv4 and IPv6 addresses and TCP ports. The legacy
guide covers devices that support TCP ADB on port 5555. IPv6 scope identifiers,
hostnames, automatic discovery, browser device connections and pairing-code
collection are outside the workflow. USB requires a supported data port and
authorization. The guide references the official Android developer documentation
and sends users to Google's Platform Tools download.
[ADB reference](https://developer.android.com/tools/adb)
[Platform Tools](https://developer.android.com/tools/releases/platform-tools)

The export boundary validates package IDs again, checks protection and disable
approvals, and emits a pair of scripts for the same selection and user 0.
Disable stops on an ADB error. Restore attempts all selected packages and exits
with an error status if any command fails. Restore enables the selected
packages. It has no saved record of the TV's original enabled state. Verify the
intended TV is the only connected ADB device before executing either script.
