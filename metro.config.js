const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Ensure CommonJS resolution compatibility for React Native / Hermes release bundles
config.resolver.unstable_enablePackageExports = false;

module.exports = config;
