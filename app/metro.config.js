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

// 3bis. Conditions d'export pour `colyseus.js`.
//    colyseus.js / @colyseus/httpie exposent une build `browser` (XMLHttpRequest,
//    supportee par React Native) et une build `import`/Node (qui importe `https`).
//    Par defaut Metro n'active `browser` que pour le web, donc sur Android/iOS il
//    prend la build Node -> echec (`https` absent en RN). On active `browser` (et
//    `react-native`) sur TOUTES les plateformes ; les paquets listant `browser`
//    avant `import` dans leur map d'exports prennent alors la bonne build.
config.resolver.unstable_conditionNames = ['react-native', 'browser', 'require', 'import'];

// 4. Imports ESM en `.js` pointant vers des sources `.ts`.
//    Les paquets @oye/* (content, client-core...) suivent la convention Node/tsc :
//    `import './x.js'` alors que le fichier est `x.ts`. tsc et Node ESM savent
//    resoudre ca, mais Metro resout `./x.js` litteralement et echoue. On intercepte
//    les imports RELATIFS en `.js` et on retente sans extension (Metro trouve alors
//    `x.ts`/`x.tsx` via sourceExts). Repli sur la resolution par defaut sinon.
const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if ((moduleName.startsWith('./') || moduleName.startsWith('../')) && moduleName.endsWith('.js')) {
    try {
      return context.resolveRequest(context, moduleName.slice(0, -3), platform);
    } catch {
      // l'extensionless n'a rien donne : laisser la resolution par defaut tenter le `.js`
    }
  }
  return (defaultResolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
