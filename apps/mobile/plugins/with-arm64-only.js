const { withGradleProperties } = require('@expo/config-plugins');

// APK beta só arm64-v8a: corta as outras arquiteturas e reduz
// drasticamente o tamanho do download fora da loja.
module.exports = function withArm64Only(config) {
  return withGradleProperties(config, (cfg) => {
    const item = cfg.modResults.find(
      (i) => i.type === 'property' && i.key === 'reactNativeArchitectures',
    );
    if (item) {
      item.value = 'arm64-v8a';
    } else {
      cfg.modResults.push({
        type: 'property',
        key: 'reactNativeArchitectures',
        value: 'arm64-v8a',
      });
    }
    return cfg;
  });
};
