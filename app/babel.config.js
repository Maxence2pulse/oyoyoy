module.exports = (api) => {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // @colyseus/schema 3 utilise des « static class blocks » → transforme-les.
      '@babel/plugin-transform-class-static-block',
      // Reanimated 4 : le plugin worklets doit rester en DERNIER.
      'react-native-worklets/plugin',
    ],
  };
};
