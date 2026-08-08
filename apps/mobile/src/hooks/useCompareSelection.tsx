import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Alert } from 'react-native';

export const COMPARE_MAX = 3;

type CompareSelectionContextValue = {
  ids: number[];
  count: number;
  has: (id: number) => boolean;
  add: (id: number) => boolean;
  remove: (id: number) => void;
  toggle: (id: number) => void;
  clear: () => void;
};

const CompareSelectionContext =
  createContext<CompareSelectionContextValue | null>(null);

export function CompareSelectionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [ids, setIds] = useState<number[]>([]);

  const has = useCallback((id: number) => ids.includes(id), [ids]);

  const add = useCallback((id: number) => {
    let added = false;
    setIds((prev) => {
      if (prev.includes(id)) return prev;
      if (prev.length >= COMPARE_MAX) {
        Alert.alert(
          'Comparação',
          `Você já selecionou ${COMPARE_MAX} postos. Remova um para adicionar outro.`,
        );
        return prev;
      }
      added = true;
      return [...prev, id];
    });
    return added;
  }, []);

  const remove = useCallback((id: number) => {
    setIds((prev) => prev.filter((x) => x !== id));
  }, []);

  const toggle = useCallback(
    (id: number) => {
      setIds((prev) => {
        if (prev.includes(id)) return prev.filter((x) => x !== id);
        if (prev.length >= COMPARE_MAX) {
          Alert.alert(
            'Comparação',
            `Você já selecionou ${COMPARE_MAX} postos. Remova um para adicionar outro.`,
          );
          return prev;
        }
        return [...prev, id];
      });
    },
    [],
  );

  const clear = useCallback(() => setIds([]), []);

  const value = useMemo(
    () => ({
      ids,
      count: ids.length,
      has,
      add,
      remove,
      toggle,
      clear,
    }),
    [ids, has, add, remove, toggle, clear],
  );

  return (
    <CompareSelectionContext.Provider value={value}>
      {children}
    </CompareSelectionContext.Provider>
  );
}

export function useCompareSelection(): CompareSelectionContextValue {
  const ctx = useContext(CompareSelectionContext);
  if (!ctx) {
    throw new Error('useCompareSelection must be used within CompareSelectionProvider');
  }
  return ctx;
}
