# Assets

Ce dossier contient les assets de l'application OY3.

## Images nécessaires

Pour que l'application fonctionne correctement, vous devez ajouter les images suivantes :

- `icon.png` - Icône de l'application (1024x1024px)
- `splash.png` - Écran de démarrage (1284x2778px)
- `adaptive-icon.png` - Icône adaptative Android (1024x1024px)
- `favicon.png` - Favicon pour le web (32x32px)

## Assets par défaut

Vous pouvez utiliser les assets par défaut d'Expo en attendant :

```bash
# Générer les assets par défaut
expo install expo-splash-screen
```

## Génération automatique

Pour générer les assets à partir d'une seule image :

```bash
# Installer l'outil de génération
npm install -g @expo/image-utils

# Générer les assets
expo install expo-app-loading
```

Les assets seront automatiquement optimisés pour chaque plateforme. 