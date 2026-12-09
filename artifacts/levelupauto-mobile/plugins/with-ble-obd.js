const { AndroidConfig, withAndroidManifest, withInfoPlist } = require("expo/config-plugins");

/**
 * Permissions for react-native-ble-plx.
 * @config-plugins/react-native-ble-plx@7 declares a peer on Expo 49, so SDK 54
 * keeps this plugin in the app instead. Background BLE is intentionally off.
 *
 * Bluetooth purpose string must match modules/diagnostics/purpose.ts.
 */
const BLUETOOTH_PURPOSE =
  "LevelUpAuto uses Bluetooth to read engine data from an OBD-II adapter you pair. Readings stay on this device. The app never controls the vehicle.";

function ensurePermission(manifest, name, extra) {
  if (!Array.isArray(manifest.manifest["uses-permission"])) {
    manifest.manifest["uses-permission"] = [];
  }
  const list = manifest.manifest["uses-permission"];
  if (list.some((item) => item.$["android:name"] === name)) return;
  list.push({ $: { "android:name": name, ...extra } });
}

function withBleObd(config) {
  config = withInfoPlist(config, (config) => {
    config.modResults.NSBluetoothAlwaysUsageDescription = BLUETOOTH_PURPOSE;
    return config;
  });

  config = withAndroidManifest(config, (config) => {
    AndroidConfig.Manifest.ensureToolsAvailable(config.modResults);
    ensurePermission(config.modResults, "android.permission.BLUETOOTH_CONNECT", {
      "tools:targetApi": "31",
    });
    ensurePermission(config.modResults, "android.permission.BLUETOOTH_SCAN", {
      "android:usesPermissionFlags": "neverForLocation",
      "tools:targetApi": "31",
    });
    return config;
  });

  return config;
}

module.exports = withBleObd;
