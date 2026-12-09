const { withEntitlementsPlist } = require("expo/config-plugins");

/**
 * Installing expo-notifications makes Expo apply that package's config plugin,
 * which sets the aps-environment push entitlement. This app only schedules
 * local notifications, so the entitlement is removed again.
 */
function withoutRemotePush(config) {
  return withEntitlementsPlist(config, (config) => {
    delete config.modResults["aps-environment"];
    return config;
  });
}

module.exports = withoutRemotePush;
