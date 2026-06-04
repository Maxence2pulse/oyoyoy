// metro.config.js — configuration Metro pour le monorepo Oye.
//
// L'app `app/` est hors du glob `packages/*` des workspaces root, mais elle
// doit pouvoir résoudre `@oye/client-core` (et d'autres `@oye/*` à venir).
// La recette standard Expo-monorepo :
//   1. `watchFolders` — Metro surveille les sources du dépôt entier.
//   2. `resolver.nodeModulesPaths` — Metro cherche dans app/node_modules ET
//      <root>/node_modules (où les workspaces `packages/*` sont hoistés).
//   3. `resolver.disableHierarchicalLookup = false` — comportement hiérarchique
//      par défaut conservé (nécessaire pour hoisting workspaces).

const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const appDir = __dirname;

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(appDir);

// 1. Surveiller l'ensemble du dépôt pour détecter les changements dans @oye/*.
config.watchFolders = [repoRoot];

// 2. Chemins de résolution des modules node.
config.resolver.nodeModulesPaths = [
  path.resolve(appDir, 'node_modules'),
  path.resolve(repoRoot, 'node_modules'),
];

// 3. Conserver la résolution hiérarchique (requise avec les workspaces npm).
config.resolver.disableHierarchicalLookup = false;

module.exports = config;
