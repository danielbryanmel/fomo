/**
 * Na web, o React Native Web só aciona com Espaço elementos de papel "button". Opções de escolha única (role radio)
 * ficavam só com Enter. Isto devolve o Espaço ao padrão de rádio (WAI-ARIA) sem mudar nada no celular.
 */
export function spaceSelects(onSelect: () => void): object {
  return {
    onKeyDown: (e: { key?: string; nativeEvent?: { key?: string }; preventDefault?: () => void }) => {
      const key = e.key ?? e.nativeEvent?.key;
      if (key === ' ' || key === 'Spacebar') {
        e.preventDefault?.();
        onSelect();
      }
    },
  };
}
