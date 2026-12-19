// Igual ao padrão do Expo (babel-preset-expo) + ícones um a um (scripts/babel/lucide-per-icon.js),
// que corta ~1,6 MB de código-fonte do pacote Web.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [require.resolve('babel-preset-expo', { paths: [require.resolve('expo/package.json')] })],
    plugins: [require('./scripts/babel/lucide-per-icon.js')],
  };
};
